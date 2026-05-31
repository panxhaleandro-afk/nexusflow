import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Send, Loader2, Eye, EyeOff, Zap } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

const PROVIDERS = [
  { value: "mock", label: "Mock (test interne)" },
  { value: "storecove", label: "Storecove" },
  { value: "ibanity", label: "Ibanity" },
  { value: "falco", label: "Falco" },
];

export function PeppolProviderSettings() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showKey, setShowKey] = useState(false);
  const [provider, setProvider] = useState("mock");
  const [senderId, setSenderId] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [keyAlreadySet, setKeyAlreadySet] = useState(false);
  const [testMode, setTestMode] = useState(true);
  const [endpointUrl, setEndpointUrl] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message_id?: string | null; http_status?: number; error?: string; endpoint?: string } | null>(null);

  useEffect(() => {
    if (!user) return;
    (async () => {
      const [{ data }, { data: hasKey }] = await Promise.all([
        supabase
          .from("company_profiles")
          .select("peppol_provider, peppol_sender_id, peppol_test_mode, peppol_endpoint_url")
          .eq("user_id", user.id)
          .maybeSingle(),
        supabase.rpc("peppol_api_key_is_set" as any),
      ]);
      if (data) {
        setProvider((data as any).peppol_provider ?? "mock");
        setSenderId((data as any).peppol_sender_id ?? "");
        setTestMode((data as any).peppol_test_mode ?? true);
        setEndpointUrl((data as any).peppol_endpoint_url ?? "");
      }
      setKeyAlreadySet(!!hasKey);
      setLoading(false);
    })();
  }, [user]);


  const save = async () => {
    if (!user) return;
    setSaving(true);
    const payload: Record<string, unknown> = {
      user_id: user.id,
      peppol_provider: provider,
      peppol_sender_id: senderId.trim() || null,
      peppol_test_mode: testMode,
      peppol_endpoint_url: endpointUrl.trim() || null,
    };
    // Only write peppol_api_key when the user typed a new value.
    // The existing key is never sent back to the browser.
    if (apiKey.trim().length > 0) {
      payload.peppol_api_key = apiKey.trim();
    }
    const { error } = await supabase
      .from("company_profiles")
      .upsert(payload as any, { onConflict: "user_id" });
    setSaving(false);
    if (error) {
      toast({ title: "Échec de l'enregistrement", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Paramètres e-Invoicing enregistrés" });
      if (apiKey.trim().length > 0) {
        setKeyAlreadySet(true);
        setApiKey("");
      }
    }
  };


  const sendFalcoTest = async () => {
    setTesting(true);
    setTestResult(null);
    const { data, error } = await supabase.functions.invoke("peppol-falco-test", { body: {} });
    setTesting(false);
    if (error) {
      setTestResult({ ok: false, error: error.message });
      toast({ title: "Échec du test Falco", description: error.message, variant: "destructive" });
      return;
    }
    setTestResult(data);
    if (data?.ok) toast({ title: "Test Falco envoyé", description: data?.message_id ? `ID: ${data.message_id}` : "Reçu sans message ID" });
    else toast({ title: "Falco a refusé l'envoi", description: data?.error || `HTTP ${data?.http_status}`, variant: "destructive" });
  };
  if (loading) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Send className="h-4 w-4" />
          e-Invoicing PEPPOL
        </CardTitle>
        <CardDescription>
          Configurez votre point d'accès PEPPOL pour l'envoi de factures électroniques.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="peppol-provider">Fournisseur</Label>
            <Select value={provider} onValueChange={setProvider}>
              <SelectTrigger id="peppol-provider">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PROVIDERS.map((p) => (
                  <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sender-id">Identifiant participant émetteur</Label>
            <Input
              id="sender-id"
              placeholder="0208:0123456789"
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">Format scheme:identifier (ex. 0208:&lt;KBO&gt; ou 9925:BE…).</p>
          </div>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="api-key">Clé API du fournisseur</Label>
          <div className="relative">
            <Input
              id="api-key"
              type={showKey ? "text" : "password"}
              autoComplete="off"
              placeholder={
                provider === "mock"
                  ? "Non requis pour le mode mock"
                  : keyAlreadySet
                  ? "•••••••• (clé enregistrée — saisir pour remplacer)"
                  : "sk_live_…"
              }
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              className="font-mono pr-10"
              disabled={provider === "mock"}
            />
            <button
              type="button"
              onClick={() => setShowKey((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              tabIndex={-1}
            >
              {showKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            {keyAlreadySet
              ? "Une clé est déjà enregistrée. Pour des raisons de sécurité, elle ne s'affiche jamais : laissez vide pour la conserver, ou saisissez une nouvelle valeur pour la remplacer."
              : "Stockée côté serveur. Jamais renvoyée au navigateur après enregistrement."}
          </p>
        </div>
        {provider !== "mock" && (
          <div className="space-y-1.5">
            <Label htmlFor="endpoint-url">URL de l'endpoint (optionnel)</Label>
            <Input
              id="endpoint-url"
              placeholder={provider === "falco" ? "https://api.falco.be" : "https://api.exemple.com"}
              value={endpointUrl}
              onChange={(e) => setEndpointUrl(e.target.value)}
              className="font-mono"
            />
            <p className="text-xs text-muted-foreground">
              {provider === "falco"
                ? "Par défaut https://api.falco.be. Modifiez seulement si Falco vous a fourni une URL dédiée."
                : "Override de l'URL de base si votre fournisseur utilise un environnement personnalisé."}
            </p>
          </div>
        )}
        <div className="flex items-center justify-between rounded-md border p-3">
          <div>
            <Label htmlFor="test-mode" className="cursor-pointer">Mode test</Label>
            <p className="text-xs text-muted-foreground">
              Les envois utilisent l'environnement de test du fournisseur (aucune facture réelle).
            </p>
          </div>
          <Switch id="test-mode" checked={testMode} onCheckedChange={setTestMode} />
        </div>
        {provider === "falco" && (
          <div className="rounded-md border p-3 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="text-sm font-medium">Test de connexion Falco</p>
                <p className="text-xs text-muted-foreground">
                  Envoie un petit UBL de test à votre endpoint Falco et affiche la réponse.
                </p>
              </div>
              <Button type="button" variant="outline" onClick={sendFalcoTest} disabled={testing}>
                {testing ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Zap className="h-4 w-4 mr-2" />}
                Envoyer un test via Falco
              </Button>
            </div>
            {testResult && (
              <div className={`rounded-md border p-2 text-xs font-mono ${testResult.ok ? "border-emerald-500/40 bg-emerald-500/5" : "border-destructive/40 bg-destructive/5"}`}>
                <div>Statut HTTP: <strong>{testResult.http_status ?? "—"}</strong></div>
                <div>Message ID: <strong>{testResult.message_id ?? "—"}</strong></div>
                {testResult.endpoint && <div className="truncate">Endpoint: {testResult.endpoint}</div>}
                {testResult.error && <div className="text-destructive">Erreur: {testResult.error}</div>}
              </div>
            )}
          </div>
        )}
        <div className="flex justify-end">
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Enregistrer
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
