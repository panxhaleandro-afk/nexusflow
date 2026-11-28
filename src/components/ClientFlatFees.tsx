import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Plus, Trash2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

const FREQ: Record<string, string> = { monthly: "Mensuel", quarterly: "Trimestriel", yearly: "Annuel" };

export function ClientFlatFees({ clientId }: { clientId: string }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const key = ["client-flat-fees", clientId];
  const [draft, setDraft] = useState({ label: "", amount: "", vat_rate: "21", frequency: "monthly", start_date: new Date().toISOString().slice(0, 10) });

  const { data: fees = [] } = useQuery({
    queryKey: key,
    queryFn: async () => {
      const { data, error } = await supabase.from("client_flat_fees").select("*").eq("client_id", clientId).order("created_at");
      if (error) throw error;
      return data;
    },
  });

  const add = useMutation({
    mutationFn: async () => {
      const amount = Number(draft.amount.replace(",", "."));
      if (!draft.label.trim() || !(amount > 0)) throw new Error("Libellé et montant positif requis");
      const { error } = await supabase.from("client_flat_fees").insert({
        created_by: user!.id, client_id: clientId, label: draft.label.trim(), amount, vat_rate: Number(draft.vat_rate), frequency: draft.frequency, start_date: draft.start_date,
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: key }); setDraft({ ...draft, label: "", amount: "" }); toast({ title: "Forfait ajouté" }); },
    onError: (e: Error) => toast({ title: "Ajout impossible", description: e.message, variant: "destructive" }),
  });
  const update = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: any }) => { const { error } = await supabase.from("client_flat_fees").update(patch).eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });
  const remove = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("client_flat_fees").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: key }),
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Forfaits contractuels</CardTitle>
        <CardDescription>Ajoutés automatiquement à la facturation mensuelle, à la fin de chaque période (trimestre civil, ou année à la date anniversaire).</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {fees.length === 0 && <p className="text-sm text-muted-foreground">Aucun forfait.</p>}
        {fees.map((f: any) => (
          <div key={f.id} className="flex flex-wrap items-center gap-3 rounded-md border p-2 text-sm">
            <span className="flex-1 font-medium">{f.label}</span>
            <span>{Number(f.amount).toFixed(2)} € HT · TVA {Number(f.vat_rate)} % · {FREQ[f.frequency]}</span>
            <span className="text-muted-foreground">dès {f.start_date.split("-").reverse().join("/")}{f.last_billed_period ? ` · dernier : ${f.last_billed_period}` : ""}</span>
            <Switch checked={f.active} onCheckedChange={(v) => update.mutate({ id: f.id, patch: { active: v } })} aria-label={`Forfait ${f.label} actif`} />
            <Button variant="ghost" size="icon" onClick={() => remove.mutate(f.id)} aria-label={`Supprimer le forfait ${f.label}`}><Trash2 className="h-4 w-4" /></Button>
          </div>
        ))}
        <div className="grid gap-2 sm:grid-cols-6 items-end">
          <div className="sm:col-span-2 space-y-1"><Label htmlFor="ff-label">Libellé</Label><Input id="ff-label" placeholder="Tenue comptable" value={draft.label} onChange={(e) => setDraft({ ...draft, label: e.target.value })} /></div>
          <div className="space-y-1"><Label htmlFor="ff-amount">Montant HT</Label><Input id="ff-amount" inputMode="decimal" value={draft.amount} onChange={(e) => setDraft({ ...draft, amount: e.target.value })} /></div>
          <div className="space-y-1"><Label>TVA</Label>
            <Select value={draft.vat_rate} onValueChange={(v) => setDraft({ ...draft, vat_rate: v })}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{["21", "12", "6", "0"].map((r) => <SelectItem key={r} value={r}>{r} %</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label>Périodicité</Label>
            <Select value={draft.frequency} onValueChange={(v) => setDraft({ ...draft, frequency: v })}><SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(FREQ).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label htmlFor="ff-start">Début</Label><Input id="ff-start" type="date" value={draft.start_date} onChange={(e) => setDraft({ ...draft, start_date: e.target.value })} /></div>
        </div>
        <Button size="sm" className="gap-1.5" onClick={() => add.mutate()} disabled={add.isPending}><Plus className="h-4 w-4" /> Ajouter un forfait</Button>
      </CardContent>
    </Card>
  );
}
