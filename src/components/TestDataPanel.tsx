import { useEffect, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Beaker, Trash2, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

interface TestCounts { users: number; clients: number; invoices: number; deadlines: number }

export default function TestDataPanel() {
  const { toast } = useToast();
  const [counts, setCounts] = useState<TestCounts | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [purging, setPurging] = useState(false);
  const [confirmPurge, setConfirmPurge] = useState(false);

  const refresh = async () => {
    const { data, error } = await supabase.rpc("count_test_data");
    if (!error && data) setCounts(data as unknown as TestCounts);
  };

  useEffect(() => { refresh(); }, []);

  const handleSeed = async () => {
    setSeeding(true);
    const { data, error } = await supabase.functions.invoke("seed-test-data", { body: {} });
    setSeeding(false);
    if (error || (data as any)?.error) {
      toast({ title: "Échec du seed", description: (data as any)?.error || error?.message, variant: "destructive" });
      return;
    }
    const s = (data as any).summary;
    toast({ title: "Données de test générées", description: `${s.users} utilisateurs, ${s.clients} clients, ${s.invoices} factures, ${s.deadlines} échéances.` });
    refresh();
  };

  const handlePurge = async () => {
    setConfirmPurge(false);
    setPurging(true);
    const { data, error } = await supabase.functions.invoke("purge-test-data", { body: {} });
    setPurging(false);
    if (error || (data as any)?.error) {
      toast({ title: "Échec de la purge", description: (data as any)?.error || error?.message, variant: "destructive" });
      return;
    }
    toast({ title: "Données de test purgées", description: `${(data as any).auth_users_deleted} utilisateurs supprimés.` });
    refresh();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Beaker className="h-4 w-4" />
          Mode test
          <Badge variant="outline" className="ml-2">environnement preview</Badge>
        </CardTitle>
        <CardDescription>
          Génère 20 utilisateurs fictifs avec données réalistes (clients, factures, échéances).
          Toutes les données portent un indicateur permettant la purge complète d'un clic.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Stat label="Utilisateurs"  value={counts?.users ?? "—"} />
          <Stat label="Clients"       value={counts?.clients ?? "—"} />
          <Stat label="Factures"      value={counts?.invoices ?? "—"} />
          <Stat label="Échéances"     value={counts?.deadlines ?? "—"} />
        </div>

        <div className="flex flex-col sm:flex-row gap-2">
          <Button onClick={handleSeed} disabled={seeding || purging || (counts?.users ?? 0) > 0}>
            {seeding ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Beaker className="h-4 w-4 mr-2" />}
            Générer 20 utilisateurs fictifs
          </Button>
          <Button variant="destructive" onClick={() => setConfirmPurge(true)} disabled={seeding || purging || (counts?.users ?? 0) === 0}>
            {purging ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Trash2 className="h-4 w-4 mr-2" />}
            Purger toutes les données de test
          </Button>
        </div>
        {(counts?.users ?? 0) > 0 && (
          <p className="text-xs text-muted-foreground">
            Pour relancer un seed, purgez d'abord les données existantes.
          </p>
        )}
      </CardContent>

      <AlertDialog open={confirmPurge} onOpenChange={setConfirmPurge}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Purger toutes les données de test ?</AlertDialogTitle>
            <AlertDialogDescription>
              Cette action supprime définitivement les {counts?.users ?? 0} utilisateurs de test
              et toutes leurs données (clients, factures, échéances, dépenses). Les vraies données
              ne sont pas affectées.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Annuler</AlertDialogCancel>
            <AlertDialogAction onClick={handlePurge} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Purger
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-md border p-3">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-2xl font-semibold tabular-nums">{value}</div>
    </div>
  );
}
