import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useTimeEntries, useSetApprovalStatus } from "@/hooks/useTimeEntries";
import { useClients } from "@/hooks/useClients";
import { useInvoices } from "@/hooks/useInvoices";
import { useUserRole } from "@/hooks/useUserRole";
import { useFirmPeople } from "@/hooks/useFirm";
import { canApproveTime } from "@/lib/roles";
import { monthlyClosing, type ClosingRow } from "@/lib/monthlyClosing";
import { ADVANCE_USAGE_SELECT, advanceUsage, type AdvanceUsageLine } from "@/lib/advances";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { AlertTriangle, FileDown, Lock, Receipt } from "lucide-react";

const eur = (n: number) => new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(n || 0);
const prevMonth = () => { const d = new Date(); d.setDate(1); d.setMonth(d.getMonth() - 1); return d.toISOString().slice(0, 7); };

function ApprovalTab() {
  const { data: entries = [] } = useTimeEntries();
  const { data: clients = [] } = useClients();
  const { data: people } = useFirmPeople();
  const { data: role } = useUserRole();
  const setApproval = useSetApprovalStatus();
  const { toast } = useToast();
  const [person, setPerson] = useState("all");
  const [client, setClient] = useState("all");
  const [month, setMonth] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const mayApprove = canApproveTime(role);

  const list = (entries as any[]).filter((e) => e.approval_status === "submitted" && !e.invoiced
    && (person === "all" || e.created_by === person) && (client === "all" || e.client_id === client) && (!month || e.date.startsWith(month)));
  const authors = [...new Set((entries as any[]).filter((e) => e.approval_status === "submitted").map((e) => e.created_by))];

  const act = async (ids: string[], status: "approved" | "draft") => {
    try { await setApproval.mutateAsync({ ids, status }); setSel(new Set()); toast({ title: `${ids.length} saisie(s) ${status === "approved" ? "validée(s)" : "renvoyée(s)"}` }); }
    catch (e: any) { toast({ title: "Action impossible", description: e.message, variant: "destructive" }); }
  };

  return (
    <Card>
      <CardContent className="space-y-4 p-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1"><Label>Collaborateur</Label>
            <Select value={person} onValueChange={setPerson}><SelectTrigger className="w-48" aria-label="Collaborateur"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Tous</SelectItem>{authors.map((a) => <SelectItem key={a} value={a}>{people?.get(a) ?? a.slice(0, 8)}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label>Client</Label>
            <Select value={client} onValueChange={setClient}><SelectTrigger className="w-56" aria-label="Client"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="all">Tous</SelectItem>{(clients as any[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent></Select></div>
          <div className="space-y-1"><Label htmlFor="appr-month">Mois</Label><Input id="appr-month" type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="w-40" /></div>
          {mayApprove && (
            <div className="ml-auto flex gap-2">
              <Button variant="outline" disabled={!sel.size} onClick={() => act([...sel], "draft")}>Renvoyer ({sel.size})</Button>
              <Button disabled={!list.length} onClick={() => act(sel.size ? [...sel] : list.map((e) => e.id), "approved")}>{sel.size ? `Valider (${sel.size})` : `Tout valider (${list.length})`}</Button>
            </div>
          )}
        </div>
        {!mayApprove && <p className="text-sm text-muted-foreground">Seul l'associé ou l'admin peut valider les heures.</p>}
        {list.length === 0 ? <p className="py-8 text-center text-sm text-muted-foreground">Aucune heure en attente de validation.</p> : (
          <Table>
            <TableHeader><TableRow><TableHead className="w-8" /><TableHead>Date</TableHead><TableHead>Collaborateur</TableHead><TableHead>Client</TableHead><TableHead>Description</TableHead><TableHead className="text-right">Durée</TableHead><TableHead className="text-right">Valeur</TableHead><TableHead /></TableRow></TableHeader>
            <TableBody>
              {list.map((e) => (
                <TableRow key={e.id}>
                  <TableCell><input type="checkbox" aria-label="Sélectionner" checked={sel.has(e.id)} onChange={(ev) => { const n = new Set(sel); if (ev.target.checked) n.add(e.id); else n.delete(e.id); setSel(n); }} /></TableCell>
                  <TableCell>{e.date}</TableCell>
                  <TableCell>{people?.get(e.created_by) ?? "—"}</TableCell>
                  <TableCell>{e.clients?.company_name ?? "—"}</TableCell>
                  <TableCell className="max-w-64 truncate">{e.description}</TableCell>
                  <TableCell className="text-right font-mono">{(e.duration_minutes / 60).toFixed(2)} h</TableCell>
                  <TableCell className="text-right font-mono">{eur((e.duration_minutes / 60) * (e.hourly_rate || 0))}</TableCell>
                  <TableCell className="text-right whitespace-nowrap">{mayApprove && <>
                    <Button size="sm" variant="ghost" onClick={() => act([e.id], "approved")}>Valider</Button>
                    <Button size="sm" variant="ghost" onClick={() => act([e.id], "draft")}>Renvoyer</Button></>}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function ClosingTab() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  const { data: role } = useUserRole();
  const [period, setPeriod] = useState(prevMonth());
  const { data: entries = [] } = useTimeEntries();
  const { data: clients = [] } = useClients();
  const { data: invoices = [] } = useInvoices();
  const { data: extra } = useQuery({
    queryKey: ["closing_inputs"],
    queryFn: async () => {
      const [ex, fees, ded] = await Promise.all([
        supabase.from("expenses").select("client_id, expense_date, amount, markup_percent, rebillable, invoiced").eq("rebillable", true).eq("invoiced", false),
        supabase.from("client_flat_fees").select("client_id, amount, frequency, start_date, end_date, active, last_billed_period").eq("active", true),
        supabase.from("invoice_lines").select(ADVANCE_USAGE_SELECT).eq("is_advance_deduction", true),
      ]);
      for (const r of [ex, fees, ded]) if (r.error) throw r.error;
      return { expenses: ex.data ?? [], fees: fees.data ?? [], advanceUsed: advanceUsage((ded.data ?? []) as unknown as AdvanceUsageLine[]) };
    },
  });
  const { data: closing } = useQuery({
    queryKey: ["monthly_closings", period],
    queryFn: async () => {
      const { data, error } = await supabase.from("monthly_closings").select("*").eq("period", period).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  const rows: ClosingRow[] = useMemo(() => !extra ? [] : monthlyClosing(period, {
    entries: entries as any, expenses: extra.expenses as any, fees: extra.fees as any, invoices: invoices as any, advanceUsed: extra.advanceUsed, clients,
  }).sort((a, b) => b.balance - a.balance), [extra, entries, invoices, period, clients]);
  const name = (id: string) => (clients as any[]).find((c) => c.id === id)?.company_name || "—";
  const T = rows.reduce((a, r) => ({ v: a.v + r.approvedValue, p: a.p + r.pendingValue, x: a.x + r.expenses + r.flatFees, adv: a.adv + r.openAdvances, inv: a.inv + r.invoicedInMonth, bal: a.bal + r.balance }), { v: 0, p: 0, x: 0, adv: 0, inv: 0, bal: 0 });

  const snap = (closing?.snapshot as any)?.rows as ClosingRow[] | undefined;
  const changed = !!snap && JSON.stringify(snap.map((r) => [r.clientId, r.approvedValue, r.balance])) !== JSON.stringify(rows.map((r) => [r.clientId, r.approvedValue, r.balance]));

  const close = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("monthly_closings").upsert({ created_by: user!.id, period, snapshot: { rows, totals: T } as any, closed_at: new Date().toISOString() }, { onConflict: "created_by,period" });
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["monthly_closings", period] }); toast({ title: `Mois ${period} clôturé` }); },
    onError: (e: any) => toast({ title: "Clôture impossible", description: e.message, variant: "destructive" }),
  });

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14); doc.text(`Clôture mensuelle ${period}`, 14, 16);
    autoTable(doc, {
      startY: 22,
      head: [["Client", "Heures validées", "Valeur validée", "Non validé", "Frais + forfaits", "Acomptes ouverts", "Facturé (mois)", "Solde à facturer"]],
      body: rows.map((r) => [name(r.clientId), r.approvedHours.toFixed(2), eur(r.approvedValue), eur(r.pendingValue), eur(r.expenses + r.flatFees), eur(r.openAdvances), eur(r.invoicedInMonth), eur(r.balance)]),
      foot: [["Total", "", eur(T.v), eur(T.p), eur(T.x), eur(T.adv), eur(T.inv), eur(T.bal)]],
    });
    doc.save(`cloture-${period}.pdf`);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1"><Label htmlFor="close-month">Mois</Label><Input id="close-month" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} className="w-40" /></div>
        {closing && <Badge variant="secondary" className="gap-1"><Lock className="h-3 w-3" /> Clôturé le {new Date(closing.closed_at).toLocaleDateString("fr-BE")}</Badge>}
        <div className="ml-auto flex gap-2">
          <Button variant="outline" className="gap-2" onClick={exportPdf} disabled={!rows.length}><FileDown className="h-4 w-4" /> Export PDF</Button>
          {canApproveTime(role) && <Button className="gap-2" onClick={() => close.mutate()} disabled={close.isPending}><Lock className="h-4 w-4" /> {closing ? "Re-clôturer" : "Clôturer le mois"}</Button>}
        </div>
      </div>
      {changed && <p className="flex items-center gap-2 text-sm text-destructive"><AlertTriangle className="h-4 w-4" /> Des chiffres ont changé depuis la clôture de ce mois.</p>}

      <div className="grid gap-4 md:grid-cols-4">
        {[["Prestations validées", T.v], ["Heures non validées", T.p], ["Acomptes à déduire", T.adv], ["Solde à facturer", T.bal]].map(([l, v]) => (
          <Card key={l as string}><CardContent className="p-4"><p className="text-xs text-muted-foreground">{l}</p><p className="text-2xl font-semibold">{eur(v as number)}</p></CardContent></Card>
        ))}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Par client</CardTitle></CardHeader>
        <CardContent>
          {rows.length === 0 ? <p className="text-sm text-muted-foreground">Rien à facturer pour ce mois.</p> : (
            <Table>
              <TableHeader><TableRow>
                <TableHead>Client</TableHead><TableHead className="text-right">Validé</TableHead><TableHead className="text-right">Non validé</TableHead>
                <TableHead className="text-right">Frais + forfaits</TableHead><TableHead className="text-right">Acomptes</TableHead><TableHead className="text-right">Facturé (mois)</TableHead>
                <TableHead className="text-right">Solde</TableHead><TableHead />
              </TableRow></TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.clientId}>
                    <TableCell>{name(r.clientId)}</TableCell>
                    <TableCell className="text-right font-mono">{eur(r.approvedValue)} <span className="text-xs text-muted-foreground">({r.approvedHours.toFixed(1)} h)</span></TableCell>
                    <TableCell className="text-right font-mono">{r.pendingValue > 0 ? <span className="text-destructive">{eur(r.pendingValue)}</span> : "—"}</TableCell>
                    <TableCell className="text-right font-mono">{eur(r.expenses + r.flatFees)}</TableCell>
                    <TableCell className="text-right font-mono">{r.openAdvances ? `−${eur(r.openAdvances)}` : "—"}</TableCell>
                    <TableCell className="text-right font-mono">{eur(r.invoicedInMonth)}</TableCell>
                    <TableCell className="text-right font-mono font-semibold">{eur(r.balance)}</TableCell>
                    <TableCell className="text-right">{r.balance > 0 && <Button size="sm" variant="ghost" className="gap-1" onClick={() => navigate(`/invoices?prepare=${r.clientId}`)}><Receipt className="h-3 w-3" /> Préparer la facture</Button>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export default function MonthlyClosing() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Clôture mensuelle</h1>
        <p className="text-sm text-muted-foreground">Validation des heures de l'équipe et solde à facturer par client.</p>
      </div>
      <Tabs defaultValue="closing">
        <TabsList><TabsTrigger value="closing">Clôture</TabsTrigger><TabsTrigger value="approval">À valider</TabsTrigger></TabsList>
        <TabsContent value="closing" className="mt-4"><ClosingTab /></TabsContent>
        <TabsContent value="approval" className="mt-4"><ApprovalTab /></TabsContent>
      </Tabs>
    </div>
  );
}
