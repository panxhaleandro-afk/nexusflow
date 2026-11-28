import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTimeEntries } from "@/hooks/useTimeEntries";
import { useClients } from "@/hooks/useClients";
import { useUserRole } from "@/hooks/useUserRole";
import { canSeeCosts } from "@/lib/roles";
import { clientProfitability, flatFeeUsage, type CostRate } from "@/lib/profitability";
import { FeatureGate } from "@/components/FeatureGate";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, Trash2 } from "lucide-react";

const eur = (n: number) => new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(n || 0);

function useCostRates() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["collaborator_cost_rates"],
    queryFn: async () => {
      const { data, error } = await supabase.from("collaborator_cost_rates").select("*").order("valid_from", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

function CostRatesCard() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const { toast } = useToast();
  const { data: rates = [] } = useCostRates();
  const [name, setName] = useState("");
  const [cost, setCost] = useState("");
  const [from, setFrom] = useState(new Date().toISOString().slice(0, 10));
  const add = useMutation({
    mutationFn: async () => {
      // Close the previous open-ended rate of the same person the day before the new one starts.
      const prev = rates.find((r) => r.collaborator_name === name && !r.valid_to && r.valid_from < from);
      if (prev) {
        const d = new Date(from); d.setDate(d.getDate() - 1);
        await supabase.from("collaborator_cost_rates").update({ valid_to: d.toISOString().slice(0, 10) }).eq("id", prev.id);
      }
      const { error } = await supabase.from("collaborator_cost_rates").insert({
        created_by: user!.id, collaborator_name: name, collaborator_user_id: name === "Cabinet" ? null : user!.id,
        hourly_cost: Number(cost), valid_from: from,
      });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["collaborator_cost_rates"] }); setCost(""); toast({ title: "Coût horaire enregistré" }); },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });
  const del = useMutation({
    mutationFn: async (id: string) => { const { error } = await supabase.from("collaborator_cost_rates").delete().eq("id", id); if (error) throw error; },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["collaborator_cost_rates"] }),
  });
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Coûts horaires</CardTitle></CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">Un nouveau coût s'applique à partir de sa date ; les heures passées gardent l'ancien coût. « Cabinet » sert de coût par défaut.</p>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1"><Label htmlFor="cr-name">Personne</Label><Input id="cr-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Cabinet" className="w-48" /></div>
          <div className="space-y-1"><Label htmlFor="cr-cost">Coût / heure (€)</Label><Input id="cr-cost" type="number" min={0} step="0.01" value={cost} onChange={(e) => setCost(e.target.value)} className="w-32" /></div>
          <div className="space-y-1"><Label htmlFor="cr-from">À partir du</Label><Input id="cr-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" /></div>
          <Button disabled={!name || cost === "" || add.isPending} onClick={() => add.mutate()}>Ajouter</Button>
        </div>
        {rates.length > 0 && (
          <Table>
            <TableHeader><TableRow><TableHead>Personne</TableHead><TableHead className="text-right">Coût / h</TableHead><TableHead>Du</TableHead><TableHead>Au</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {rates.map((r) => (
                <TableRow key={r.id}>
                  <TableCell>{r.collaborator_name}</TableCell>
                  <TableCell className="text-right font-mono">{eur(Number(r.hourly_cost))}</TableCell>
                  <TableCell>{r.valid_from}</TableCell>
                  <TableCell>{r.valid_to || "—"}</TableCell>
                  <TableCell className="text-right"><Button variant="ghost" size="icon" aria-label="Supprimer" onClick={() => del.mutate(r.id)}><Trash2 className="h-4 w-4" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export default function Profitability() {
  const { data: role, isLoading: roleLoading } = useUserRole();
  const { data: entries = [], isLoading } = useTimeEntries();
  const { data: clients = [] } = useClients();
  const { data: rates = [] } = useCostRates();
  const monthKey = new Date().toISOString().slice(0, 7);
  const { data: fees = [] } = useQuery({
    queryKey: ["client_flat_fees", "active"],
    queryFn: async () => {
      const { data, error } = await supabase.from("client_flat_fees").select("id, client_id, label, amount, frequency").eq("active", true);
      if (error) throw error;
      return data;
    },
  });

  const rows = useMemo(() => clientProfitability(entries as any, rates as unknown as CostRate[]), [entries, rates]);
  const name = (id: string) => (clients as any[]).find((c) => c.id === id)?.company_name || "—";
  const totals = rows.reduce((a, r) => ({ wip: a.wip + r.wip, value: a.value + r.value, inv: a.inv + r.invoicedValue, margin: a.margin + r.margin }), { wip: 0, value: 0, inv: 0, margin: 0 });

  const alerts = useMemo(() => (fees as any[]).map((f) => {
    const months = f.frequency === "quarterly" ? 3 : f.frequency === "yearly" ? 12 : 1;
    const start = new Date(); start.setMonth(start.getMonth() - (months - 1)); start.setDate(1);
    const startKey = start.toISOString().slice(0, 10);
    const spent = (entries as any[]).filter((e) => e.client_id === f.client_id && e.date >= startKey)
      .reduce((s, e) => s + ((e.duration_minutes || 0) / 60) * (e.hourly_rate || 0), 0);
    return { ...f, spent, ...flatFeeUsage(spent, Number(f.amount)) };
  }).filter((f) => f.alert), [fees, entries]);

  if (roleLoading) return null;
  if (!canSeeCosts(role)) return <p className="py-12 text-center text-muted-foreground">Cette page n'est pas accessible aux collaborateurs.</p>;

  return (
    <FeatureGate requiredPlan="pro">
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Rentabilité</h1>
          <p className="text-sm text-muted-foreground">En-cours non facturé, marge et taux de réalisation par client ({monthKey}).</p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">En-cours non facturé</p><p className="text-2xl font-semibold">{eur(totals.wip)}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Taux de réalisation</p><p className="text-2xl font-semibold">{totals.value > 0 ? `${Math.round((totals.inv / totals.value) * 100)} %` : "—"}</p></CardContent></Card>
          <Card><CardContent className="p-4"><p className="text-xs text-muted-foreground">Marge sur le facturé</p><p className="text-2xl font-semibold">{eur(totals.margin)}</p></CardContent></Card>
        </div>

        {alerts.length > 0 && (
          <Card className="border-destructive/50">
            <CardHeader><CardTitle className="text-base flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-destructive" /> Forfaits bientôt dépassés</CardTitle></CardHeader>
            <CardContent className="space-y-1 text-sm">
              {alerts.map((a) => (
                <p key={a.id}><span className="font-medium">{name(a.client_id)}</span> — {a.label} : {eur(a.spent)} de temps pour {eur(Number(a.amount))} de forfait <Badge variant="destructive">{Math.round(a.ratio * 100)} %</Badge></p>
              ))}
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader><CardTitle className="text-base">Par client</CardTitle></CardHeader>
          <CardContent>
            {isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p> : rows.length === 0 ? <p className="text-sm text-muted-foreground">Aucune prestation encodée.</p> : (
              <Table>
                <TableHeader><TableRow>
                  <TableHead>Client</TableHead><TableHead className="text-right">Heures</TableHead><TableHead className="text-right">Valeur</TableHead>
                  <TableHead className="text-right">Facturé</TableHead><TableHead className="text-right">En-cours</TableHead><TableHead className="text-right">Coût</TableHead>
                  <TableHead className="text-right">Marge</TableHead><TableHead className="text-right">Réalisation</TableHead>
                </TableRow></TableHeader>
                <TableBody>
                  {rows.sort((a, b) => b.wip - a.wip).map((r) => (
                    <TableRow key={r.clientId}>
                      <TableCell>{name(r.clientId)}</TableCell>
                      <TableCell className="text-right font-mono">{r.hours.toFixed(1)}</TableCell>
                      <TableCell className="text-right font-mono">{eur(r.value)}</TableCell>
                      <TableCell className="text-right font-mono">{eur(r.invoicedValue)}</TableCell>
                      <TableCell className="text-right font-mono">{eur(r.wip)}</TableCell>
                      <TableCell className="text-right font-mono">{eur(r.cost)}</TableCell>
                      <TableCell className={`text-right font-mono ${r.margin < 0 ? "text-destructive" : ""}`}>{eur(r.margin)}</TableCell>
                      <TableCell className="text-right">{r.realisation == null ? "—" : `${Math.round(r.realisation)} %`}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <CostRatesCard />
      </div>
    </FeatureGate>
  );
}
