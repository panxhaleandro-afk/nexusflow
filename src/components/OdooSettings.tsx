import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Loader2, PlugZap, RefreshCw } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { saveOwnRow } from "@/lib/saveOwnRow";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

const RATES = ["21", "12", "6", "0"];

export function OdooSettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [form, setForm] = useState({ enabled: false, monthly_auto_transfer: false, url: "", database: "", username: "", sales_account_code: "700000", journal_code: "INV" });
  const [taxMap, setTaxMap] = useState<Record<string, string>>({});
  const [apiKey, setApiKey] = useState("");
  const [busy, setBusy] = useState<"" | "save" | "test" | "pull">("");

  const { data, isLoading } = useQuery({
    queryKey: ["odoo-settings", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return null;
      const [{ data: s }, { data: hasKey }, { data: logs }] = await Promise.all([
        supabase.from("odoo_settings").select("enabled, monthly_auto_transfer, url, database, username, sales_account_code, journal_code, tax_map, last_test_at, last_test_ok, last_test_message").eq("user_id", user.id).maybeSingle(),
        supabase.rpc("odoo_api_key_is_set"),
        supabase.from("odoo_sync_log").select("id, action, ok, message, created_at").order("created_at", { ascending: false }).limit(8),
      ]);
      return { s, hasKey: !!hasKey, logs: logs ?? [] };
    },
  });

  useEffect(() => {
    if (!data?.s) return;
    const s = data.s as any;
    setForm({ enabled: s.enabled, monthly_auto_transfer: s.monthly_auto_transfer ?? false, url: s.url ?? "", database: s.database ?? "", username: s.username ?? "", sales_account_code: s.sales_account_code ?? "", journal_code: s.journal_code ?? "" });
    setTaxMap(Object.fromEntries(Object.entries(s.tax_map ?? {}).map(([k, v]) => [k, String(v)])));
  }, [data?.s]);

  const save = async () => {
    if (!user) return false;
    if (form.url && !/^https:\/\//i.test(form.url)) {
      toast({ title: "L'adresse Odoo doit commencer par https://", variant: "destructive" });
      return false;
    }
    setBusy("save");
    const tax_map = Object.fromEntries(Object.entries(taxMap).filter(([, v]) => /^\d+$/.test(v)).map(([k, v]) => [k, Number(v)]));
    const row: any = { user_id: user.id, ...form, url: form.url.trim().replace(/\/+$/, ""), tax_map };
    const previous = data?.s;
    if (apiKey.trim() || row.url !== (previous?.url ?? "") || form.database !== (previous?.database ?? "") || form.username !== (previous?.username ?? "")) {
      row.last_test_ok = false;
    }
    if (apiKey.trim()) row.api_key = apiKey.trim();
    const { error } = await saveOwnRow("odoo_settings", user.id, row);
    setBusy("");
    if (error) { toast({ title: "Enregistrement impossible", description: error.message, variant: "destructive" }); return false; }
    setApiKey("");
    qc.invalidateQueries({ queryKey: ["odoo-settings"] });
    qc.invalidateQueries({ queryKey: ["odoo-delegation"] });
    toast({ title: "Réglages Odoo enregistrés" });
    return true;
  };

  const run = async (action: "test" | "pull") => {
    if (action === "test" && !(await save())) return;
    setBusy(action);
    const { data: r, error } = await supabase.functions.invoke("odoo", { body: { action } });
    setBusy("");
    qc.invalidateQueries({ queryKey: ["odoo-settings"] });
    qc.invalidateQueries({ queryKey: ["invoices"] });
    if (error || !r?.ok) toast({ title: action === "test" ? "Connexion échouée" : "Synchronisation échouée", description: r?.error ?? error?.message, variant: "destructive" });
    else toast({ title: action === "test" ? "Connexion réussie" : "Synchronisation terminée", description: r.message ?? `${r.checked ?? 0} facture(s) vérifiée(s), ${r.updated ?? 0} mise(s) à jour` });
  };

  if (isLoading) return null;
  const s = data?.s as any;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><PlugZap className="h-5 w-5" /> Facturation Odoo</CardTitle>
        <CardDescription>
          NexusFlow prépare les lignes (régie, forfaits, frais refacturés) et les envoie à Odoo en brouillon. Odoo attribue le numéro officiel, envoie la facture et suit le paiement.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-3">
          <Switch id="odoo-enabled" checked={form.enabled} onCheckedChange={(v) => setForm({ ...form, enabled: v })} />
          <Label htmlFor="odoo-enabled">Déléguer la facturation et Peppol à Odoo</Label>
        </div>
        <div className="flex items-center gap-3">
          <Switch id="odoo-monthly" checked={form.monthly_auto_transfer} disabled={!form.enabled} onCheckedChange={(v) => setForm({ ...form, monthly_auto_transfer: v })} />
          <Label htmlFor="odoo-monthly">Transférer automatiquement les brouillons mensuels vers Odoo</Label>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5"><Label htmlFor="odoo-url">Adresse de votre Odoo</Label><Input id="odoo-url" placeholder="https://moncabinet.odoo.com" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="odoo-db">Nom de la base</Label><Input id="odoo-db" placeholder="moncabinet" value={form.database} onChange={(e) => setForm({ ...form, database: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="odoo-user">Identifiant (email de connexion Odoo)</Label><Input id="odoo-user" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="odoo-key">Clé API {data?.hasKey && <Badge variant="secondary" className="ml-1">enregistrée</Badge>}</Label>
            <Input id="odoo-key" type="password" autoComplete="off" placeholder={data?.hasKey ? "Laisser vide pour conserver" : "Mon profil → Sécurité → Clés API"} value={apiKey} onChange={(e) => setApiKey(e.target.value)} />
          </div>
          <div className="space-y-1.5"><Label htmlFor="odoo-account">Compte de vente</Label><Input id="odoo-account" value={form.sales_account_code} onChange={(e) => setForm({ ...form, sales_account_code: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="odoo-journal">Code du journal de ventes</Label><Input id="odoo-journal" value={form.journal_code} onChange={(e) => setForm({ ...form, journal_code: e.target.value })} /></div>
        </div>
        <div className="space-y-1.5">
          <Label>Taxes Odoo par taux (facultatif — sinon recherche automatique de la taxe de vente au même taux)</Label>
          <div className="grid gap-2 sm:grid-cols-4">
            {RATES.map((r) => (
              <div key={r} className="flex items-center gap-2">
                <span className="w-10 text-sm text-muted-foreground">{r} %</span>
                <Input aria-label={`Identifiant de taxe Odoo ${r} %`} placeholder="ID" value={taxMap[r] ?? ""} onChange={(e) => setTaxMap({ ...taxMap, [r]: e.target.value.replace(/\D/g, "") })} />
              </div>
            ))}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={save} disabled={!!busy}>{busy === "save" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Enregistrer</Button>
          <Button variant="outline" onClick={() => run("test")} disabled={!!busy}>{busy === "test" && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Tester la connexion</Button>
          <Button variant="outline" onClick={() => run("pull")} disabled={!!busy}>{busy === "pull" ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <RefreshCw className="mr-2 h-4 w-4" />}Synchroniser maintenant</Button>
        </div>
        {s?.last_test_at && (
          <p className={`text-sm ${s.last_test_ok ? "text-primary" : "text-destructive"}`}>
            Dernier test ({new Date(s.last_test_at).toLocaleString("fr-BE")}) : {s.last_test_message}
          </p>
        )}
        {data?.logs?.length ? (
          <div className="space-y-1">
            <p className="text-sm font-medium">Derniers échanges</p>
            <ul className="space-y-1 text-xs text-muted-foreground">
              {data.logs.map((l: any) => (
                <li key={l.id}><span className={l.ok ? "text-primary" : "text-destructive"}>{l.ok ? "✓" : "✗"}</span> {new Date(l.created_at).toLocaleString("fr-BE")} — {l.action} — {l.message}</li>
              ))}
            </ul>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
