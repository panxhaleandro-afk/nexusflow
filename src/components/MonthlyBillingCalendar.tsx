import { useMemo, useState } from "react";
import { isInvoiceableTimeEntry } from "@/lib/timeApproval";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format, startOfMonth, addMonths } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarClock, Play, CheckCircle2, AlertTriangle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";

const eur = (n: number) => `€${n.toFixed(2)}`;

export default function MonthlyBillingCalendar({ entries, expenses }: { entries: any[]; expenses: any[] }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [running, setRunning] = useState(false);

  const now = new Date();
  const nextRun = startOfMonth(addMonths(now, 1));
  const prevMonthStart = startOfMonth(addMonths(now, -1));
  const monthStart = startOfMonth(now);
  const monthKey = format(now, "yyyy-MM");
  const prevKey = format(prevMonthStart, "yyyy-MM");

  const { data: runs = [] } = useQuery({
    queryKey: ["monthly_invoice_runs"],
    enabled: !!user,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("monthly_invoice_runs" as any)
        .select("*")
        .order("created_at", { ascending: false })
        .limit(12);
      if (error) throw error;
      return data as any[];
    },
  });

  // What a run for this month bills: everything approved and still open up to the end of it, as in monthly-invoicing.
  const preview = (key: string) => {
    const by: Record<string, { name: string; time: number; exp: number }> = {};
    for (const e of entries) {
      if (!isInvoiceableTimeEntry(e) || !e.date || e.date.slice(0, 7) > key) continue;
      const c = (by[e.client_id] ||= { name: e.clients?.company_name || "Client", time: 0, exp: 0 });
      c.time += (e.duration_minutes / 60) * (e.hourly_rate || 0);
    }
    for (const x of expenses) {
      if (!x.rebillable || x.invoiced || !x.client_id || x.expense_date > format(addMonths(new Date(key + "-01"), 1), "yyyy-MM-01")) continue;
      if (x.expense_date.slice(0, 7) > key) continue;
      const c = (by[x.client_id] ||= { name: entries.find((e) => e.client_id === x.client_id)?.clients?.company_name || "Client", time: 0, exp: 0 });
      c.exp += Number(x.amount) * (1 + Number(x.markup_percent || 0) / 100);
    }
    return Object.values(by);
  };
  const upcoming = useMemo(() => preview(monthKey), [entries, expenses, monthKey]);
  const pendingPrev = useMemo(() => preview(prevKey).filter((c) => c.time > 0 || c.exp > 0), [entries, expenses, prevKey]);

  const runNow = async () => {
    setRunning(true);
    try {
      const { data, error } = await supabase.functions.invoke("monthly-invoicing", { body: {} });
      if (error) throw error;
      if (data?.error) throw new Error(data.error);
      const errors = data?.errors ?? [];
      toast({ title: errors.length ? "Facturation terminée avec des erreurs" : `${data.invoices_created} facture(s) brouillon créée(s)`,
        description: errors.length ? errors.join("; ") : `Période ${format(prevMonthStart, "MMMM yyyy", { locale: fr })}${data.odoo_transfer ? ` · ${data.odoo_transfer.transferred} brouillon(s) transféré(s) à Odoo` : ""}`,
        variant: errors.length ? "destructive" : "default" });
      ["invoices", "time_entries", "expenses", "monthly_invoice_runs", "client_flat_fees", "client-flat-fees", "advance_deductions", "closing_inputs"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    } finally {
      setRunning(false);
    }
  };

  return (
    <Card className="mb-4">
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <CalendarClock className="h-4 w-4" /> Facturation mensuelle automatique
        </CardTitle>
      </CardHeader>
      <CardContent className="grid gap-4 md:grid-cols-3 text-sm">
        <div className="space-y-2">
          <p className="text-muted-foreground">Prochaine génération</p>
          <p className="text-lg font-semibold capitalize">{format(nextRun, "EEEE d MMMM yyyy", { locale: fr })}</p>
          <p className="text-xs text-muted-foreground">
            Une facture brouillon par client pour {format(monthStart, "MMMM", { locale: fr })} (prestations + frais refacturés).
          </p>
          {pendingPrev.length > 0 && (
            <Button size="sm" variant="outline" className="gap-2" onClick={runNow} disabled={running}>
              <Play className="h-3 w-3" /> {running ? "Génération…" : `Générer ${format(prevMonthStart, "MMMM", { locale: fr })} maintenant`}
            </Button>
          )}
        </div>
        <div className="space-y-2">
          <p className="text-muted-foreground">À facturer ce mois ({upcoming.length} client{upcoming.length > 1 ? "s" : ""})</p>
          <div className="space-y-1 max-h-32 overflow-auto">
            {upcoming.length === 0 && <p className="text-xs text-muted-foreground">Rien pour l'instant.</p>}
            {upcoming.map((c) => (
              <div key={c.name} className="flex justify-between gap-2">
                <span className="truncate">{c.name}</span>
                <span className="font-mono text-xs shrink-0">{eur(c.time + c.exp)}{c.exp > 0 && " · frais"}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          <p className="text-muted-foreground">Historique</p>
          <div className="space-y-1 max-h-32 overflow-auto">
            {runs.length === 0 && <p className="text-xs text-muted-foreground">Aucune génération encore.</p>}
            {runs.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1 capitalize">
                  {r.error ? <AlertTriangle className="h-3 w-3 text-destructive" /> : <CheckCircle2 className="h-3 w-3 text-primary" />}
                  {format(new Date(r.period + "-01"), "MMMM yyyy", { locale: fr })}
                </span>
                <span className="flex items-center gap-1">
                  <Badge variant="outline" className="text-xs">{r.invoices_created} facture(s)</Badge>
                  <span className="text-xs text-muted-foreground">{r.trigger === "manual" ? "manuel" : "auto"}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
