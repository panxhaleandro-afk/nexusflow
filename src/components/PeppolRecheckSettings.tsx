import { useEffect, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Radio, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

const KEYS = [
  "peppol_recheck_enabled",
  "peppol_recheck_interval_days",
  "peppol_recheck_batch_size",
] as const;

export default function PeppolRecheckSettings() {
  const { toast } = useToast();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState(false);
  const [enabled, setEnabled] = useState(false);
  const [intervalDays, setIntervalDays] = useState(30);
  const [batchSize, setBatchSize] = useState(50);

  useEffect(() => {
    supabase
      .from("app_settings")
      .select("key,value")
      .in("key", KEYS as unknown as string[])
      .then(({ data }) => {
        const map = new Map((data ?? []).map((r) => [r.key, r.value]));
        setEnabled((map.get("peppol_recheck_enabled") ?? "false") === "true");
        setIntervalDays(parseInt(map.get("peppol_recheck_interval_days") ?? "30", 10) || 30);
        setBatchSize(parseInt(map.get("peppol_recheck_batch_size") ?? "50", 10) || 50);
        setLoading(false);
      });
  }, []);

  const save = async () => {
    setSaving(true);
    const rows = [
      { key: "peppol_recheck_enabled", value: enabled ? "true" : "false" },
      { key: "peppol_recheck_interval_days", value: String(intervalDays) },
      { key: "peppol_recheck_batch_size", value: String(batchSize) },
    ];
    const { error } = await supabase.from("app_settings").upsert(rows, { onConflict: "key" });
    setSaving(false);
    if (error) toast({ title: "Échec de l'enregistrement", description: error.message, variant: "destructive" });
    else toast({ title: "Paramètres PEPPOL enregistrés" });
  };

  const runNow = async () => {
    setRunning(true);
    const { data, error } = await supabase.functions.invoke("peppol-recheck-cron", { body: {} });
    setRunning(false);
    if (error) toast({ title: "Échec", description: error.message, variant: "destructive" });
    else
      toast({
        title: "Re-vérification lancée",
        description: data?.skipped
          ? "La planification est désactivée."
          : `${data?.processed ?? 0} client(s) vérifié(s), ${data?.capable ?? 0} capable(s).`,
      });
  };

  if (loading) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Radio className="h-4 w-4" />
          Re-vérifications PEPPOL automatiques
        </CardTitle>
        <CardDescription>
          Planification quotidienne (07:30) qui revérifie les clients dont le lookup SMP est obsolète.
          L'historique est conservé par client.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex items-center gap-3">
          <Switch id="peppol-recheck-enabled" checked={enabled} onCheckedChange={setEnabled} />
          <Label htmlFor="peppol-recheck-enabled" className="cursor-pointer">
            {enabled ? "Activée" : "Désactivée"}
          </Label>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="interval">Intervalle (jours)</Label>
            <Input
              id="interval"
              type="number"
              min={1}
              max={365}
              value={intervalDays}
              onChange={(e) => setIntervalDays(parseInt(e.target.value || "30", 10))}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="batch">Lot par exécution</Label>
            <Input
              id="batch"
              type="number"
              min={1}
              max={500}
              value={batchSize}
              onChange={(e) => setBatchSize(parseInt(e.target.value || "50", 10))}
            />
          </div>
        </div>
        <div className="flex gap-2 pt-2">
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Enregistrer
          </Button>
          <Button variant="outline" onClick={runNow} disabled={running}>
            {running && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            Lancer maintenant
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
