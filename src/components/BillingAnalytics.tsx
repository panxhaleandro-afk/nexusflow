import { useMemo, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend, Area, AreaChart } from "recharts";
import { startOfMonth, startOfQuarter, startOfYear, isAfter, parseISO, format, subMonths, endOfMonth, isBefore } from "date-fns";
import { fr } from "date-fns/locale";
import { AlertTriangle, TrendingUp, TrendingDown, FileDown, Wallet, Receipt } from "lucide-react";
import FinancialAdvisor from "@/components/FinancialAdvisor";

interface BillingAnalyticsProps {
  invoices: any[];
  timeEntries: any[];
  expenses?: any[];
}

type Period = "month" | "quarter" | "year" | "all";

const COLORS = [
  "hsl(170, 60%, 45%)",
  "hsl(210, 70%, 15%)",
  "hsl(195, 60%, 55%)",
  "hsl(30, 80%, 55%)",
  "hsl(280, 50%, 55%)",
  "hsl(350, 65%, 55%)",
  "hsl(120, 40%, 50%)",
  "hsl(45, 85%, 50%)",
];

const MANDATE_LABELS: Record<string, string> = {
  vat_returns: "Déclarations TVA",
  income_tax: "IPP",
  corporate_tax: "ISoc",
  annual_accounts: "Comptes annuels",
  payroll: "Payroll",
  bookkeeping: "Comptabilité",
  advisory: "Conseil",
  other: "Autre",
};

const EXPENSE_LABELS: Record<string, string> = {
  loyer: "Loyer",
  fournitures: "Fournitures",
  logiciels: "Logiciels",
  transport: "Transport",
  honoraires: "Honoraires",
  telecom: "Télécom",
  assurances: "Assurances",
  salaires: "Salaires",
  marketing: "Marketing",
  divers: "Divers",
  general: "Général",
};

function getPeriodStart(period: Period): Date | null {
  const now = new Date();
  if (period === "month") return startOfMonth(now);
  if (period === "quarter") return startOfQuarter(now);
  if (period === "year") return startOfYear(now);
  return null;
}

function formatCurrency(amount: number) {
  return `€${amount.toFixed(2)}`;
}

export default function BillingAnalytics({ invoices, timeEntries, expenses = [] }: BillingAnalyticsProps) {
  const [period, setPeriod] = useState<Period>("year");
  const periodStart = useMemo(() => getPeriodStart(period), [period]);

  const filteredInvoices = useMemo(() => {
    if (!periodStart) return invoices;
    return invoices.filter((i) => isAfter(parseISO(i.issue_date), periodStart));
  }, [invoices, periodStart]);

  const filteredEntries = useMemo(() => {
    if (!periodStart) return timeEntries;
    return timeEntries.filter((e) => isAfter(parseISO(e.date), periodStart));
  }, [timeEntries, periodStart]);

  const filteredExpenses = useMemo(() => {
    if (!periodStart) return expenses;
    return expenses.filter((e) => isAfter(parseISO(e.expense_date), periodStart));
  }, [expenses, periodStart]);

  // --- Profitability per client ---
  const profitabilityData = useMemo(() => {
    const clientMap: Record<string, { name: string; revenue: number; cost: number }> = {};
    for (const inv of filteredInvoices) {
      if (inv.status !== "paid") continue;
      const cid = inv.client_id;
      if (!clientMap[cid]) clientMap[cid] = { name: inv.clients?.company_name || "—", revenue: 0, cost: 0 };
      clientMap[cid].revenue += Number(inv.total);
    }
    for (const e of filteredEntries) {
      if (!e.client_id || !e.hourly_rate) continue;
      const cid = e.client_id;
      if (!clientMap[cid]) clientMap[cid] = { name: e.clients?.company_name || "—", revenue: 0, cost: 0 };
      clientMap[cid].cost += (e.duration_minutes / 60) * Number(e.hourly_rate);
    }
    return Object.values(clientMap)
      .map((c) => ({ ...c, margin: c.revenue - c.cost, marginPct: c.revenue > 0 ? ((c.revenue - c.cost) / c.revenue) * 100 : 0 }))
      .sort((a, b) => b.revenue - a.revenue);
  }, [filteredInvoices, filteredEntries]);

  // --- Revenue per service ---
  const serviceData = useMemo(() => {
    const serviceMap: Record<string, number> = {};
    for (const e of filteredEntries) {
      if (!e.billable || !e.hourly_rate) continue;
      const mt = e.client_mandates?.mandate_type || "other";
      const amount = (e.duration_minutes / 60) * Number(e.hourly_rate);
      serviceMap[mt] = (serviceMap[mt] || 0) + amount;
    }
    return Object.entries(serviceMap)
      .map(([key, value]) => ({ name: MANDATE_LABELS[key] || key, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value);
  }, [filteredEntries]);

  // --- Expenses by category ---
  const expenseCategoryData = useMemo(() => {
    const catMap: Record<string, number> = {};
    for (const e of filteredExpenses) {
      const cat = e.category || "general";
      catMap[cat] = (catMap[cat] || 0) + Number(e.amount);
    }
    return Object.entries(catMap)
      .map(([key, value]) => ({ name: EXPENSE_LABELS[key] || key, value: Math.round(value * 100) / 100 }))
      .sort((a, b) => b.value - a.value);
  }, [filteredExpenses]);

  // --- Write-off tracking ---
  const writeOffData = useMemo(() => {
    const clientMap: Record<string, { name: string; billableValue: number; invoicedTotal: number }> = {};
    for (const e of filteredEntries) {
      if (!e.client_id || !e.billable || !e.hourly_rate) continue;
      const cid = e.client_id;
      if (!clientMap[cid]) clientMap[cid] = { name: e.clients?.company_name || "—", billableValue: 0, invoicedTotal: 0 };
      clientMap[cid].billableValue += (e.duration_minutes / 60) * Number(e.hourly_rate);
    }
    for (const inv of filteredInvoices) {
      if (inv.status === "cancelled") continue;
      const cid = inv.client_id;
      if (!clientMap[cid]) clientMap[cid] = { name: inv.clients?.company_name || "—", billableValue: 0, invoicedTotal: 0 };
      clientMap[cid].invoicedTotal += Number(inv.total);
    }
    return Object.values(clientMap)
      .map((c) => {
        const writeOff = c.billableValue - c.invoicedTotal;
        const writeOffPct = c.billableValue > 0 ? (writeOff / c.billableValue) * 100 : 0;
        return { ...c, writeOff: Math.max(0, writeOff), writeOffPct: Math.max(0, writeOffPct) };
      })
      .filter((c) => c.billableValue > 0)
      .sort((a, b) => b.writeOffPct - a.writeOffPct);
  }, [filteredInvoices, filteredEntries]);

  // --- Monthly revenue vs expenses (last 12 months) ---
  const monthlyData = useMemo(() => {
    const now = new Date();
    const months: { label: string; start: Date; end: Date }[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = subMonths(now, i);
      months.push({ label: format(d, "MMM yy", { locale: fr }), start: startOfMonth(d), end: endOfMonth(d) });
    }
    return months.map((m) => {
      const invoiced = invoices
        .filter((inv: any) => { const d = parseISO(inv.issue_date); return !isBefore(d, m.start) && !isAfter(d, m.end) && inv.status !== "cancelled"; })
        .reduce((s: number, inv: any) => s + Number(inv.total), 0);
      const paid = invoices
        .filter((inv: any) => { const d = parseISO(inv.issue_date); return !isBefore(d, m.start) && !isAfter(d, m.end) && inv.status === "paid"; })
        .reduce((s: number, inv: any) => s + Number(inv.total), 0);
      const expenseTotal = expenses
        .filter((e: any) => { const d = parseISO(e.expense_date); return !isBefore(d, m.start) && !isAfter(d, m.end); })
        .reduce((s: number, e: any) => s + Number(e.amount), 0);
      return {
        name: m.label,
        facturé: Math.round(invoiced * 100) / 100,
        encaissé: Math.round(paid * 100) / 100,
        dépenses: Math.round(expenseTotal * 100) / 100,
      };
    });
  }, [invoices, expenses]);

  const totalRevenue = profitabilityData.reduce((s, c) => s + c.revenue, 0);
  const totalCost = profitabilityData.reduce((s, c) => s + c.cost, 0);
  const totalMargin = totalRevenue - totalCost;
  const totalExpenses = filteredExpenses.reduce((s: number, e: any) => s + Number(e.amount), 0);
  const netResult = totalRevenue - totalExpenses;
  const totalInvoiced = filteredInvoices.filter((i: any) => i.status !== "cancelled").reduce((s: number, i: any) => s + Number(i.total), 0);
  const recoveryRate = totalInvoiced > 0 ? (totalRevenue / totalInvoiced) * 100 : 0;

  // AI advisor data
  const aiData = useMemo(() => {
    const expensesByCategory: Record<string, number> = {};
    for (const e of filteredExpenses) {
      const cat = EXPENSE_LABELS[e.category] || e.category;
      expensesByCategory[cat] = (expensesByCategory[cat] || 0) + Number(e.amount);
    }
    return {
      totalRevenue,
      totalExpenses,
      totalCost,
      margin: totalMargin,
      recoveryRate,
      expensesByCategory,
      monthlyRevenue: monthlyData.map((m) => ({ month: m.name, revenue: m.encaissé, expenses: m.dépenses })),
    };
  }, [totalRevenue, totalExpenses, totalCost, totalMargin, recoveryRate, filteredExpenses, monthlyData]);

  const exportCsv = useCallback(() => {
    const BOM = "\uFEFF";
    const sep = ";";
    const lines: string[] = [];
    lines.push("=== Rentabilité par client ===");
    lines.push(["Client", "Revenus (€)", "Coût temps (€)", "Marge (€)", "Marge (%)"].join(sep));
    for (const c of profitabilityData) {
      lines.push([c.name, c.revenue.toFixed(2), c.cost.toFixed(2), c.margin.toFixed(2), c.marginPct.toFixed(1)].join(sep));
    }
    lines.push(["TOTAL", totalRevenue.toFixed(2), totalCost.toFixed(2), totalMargin.toFixed(2), totalRevenue > 0 ? ((totalMargin / totalRevenue) * 100).toFixed(1) : "0"].join(sep));
    lines.push("");
    lines.push("=== Revenus par type de mandat ===");
    lines.push(["Type de mandat", "Montant (€)"].join(sep));
    for (const s of serviceData) lines.push([s.name, s.value.toFixed(2)].join(sep));
    lines.push("");
    lines.push("=== Dépenses par catégorie ===");
    lines.push(["Catégorie", "Montant (€)"].join(sep));
    for (const c of expenseCategoryData) lines.push([c.name, c.value.toFixed(2)].join(sep));
    lines.push("");
    lines.push("=== Write-offs / Non facturé ===");
    lines.push(["Client", "Facturable (€)", "Facturé (€)", "Write-off (€)", "Write-off (%)"].join(sep));
    for (const c of writeOffData) lines.push([c.name, c.billableValue.toFixed(2), c.invoicedTotal.toFixed(2), c.writeOff.toFixed(2), c.writeOffPct.toFixed(1)].join(sep));
    const csv = BOM + lines.join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `analyse-facturation-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }, [profitabilityData, serviceData, expenseCategoryData, writeOffData, totalRevenue, totalCost, totalMargin]);

  return (
    <div className="space-y-6">
      {/* Period selector */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-foreground">Analyse facturation & dépenses</h2>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={exportCsv}>
            <FileDown className="h-4 w-4" /> Export CSV
          </Button>
          <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="month">Ce mois</SelectItem>
              <SelectItem value="quarter">Ce trimestre</SelectItem>
              <SelectItem value="year">Cette année</SelectItem>
              <SelectItem value="all">Tout</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 md:grid-cols-5">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
              <TrendingUp className="h-4 w-4" /> CA encaissé
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(totalRevenue)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
              <Wallet className="h-4 w-4" /> Dépenses
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(totalExpenses)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
              {netResult >= 0 ? <TrendingUp className="h-4 w-4 text-green-600" /> : <TrendingDown className="h-4 w-4 text-destructive" />}
              Résultat net
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className={`text-2xl font-bold ${netResult >= 0 ? "text-green-600" : "text-destructive"}`}>
              {formatCurrency(netResult)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Marge brute</CardTitle>
          </CardHeader>
          <CardContent>
            <p className={`text-2xl font-bold ${totalMargin >= 0 ? "text-foreground" : "text-destructive"}`}>
              {formatCurrency(totalMargin)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
              <Receipt className="h-4 w-4" /> Recouvrement
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{recoveryRate.toFixed(1)}%</p>
          </CardContent>
        </Card>
      </div>

      {/* Monthly revenue vs expenses trend */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">CA vs Dépenses — 12 derniers mois</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                <defs>
                  <linearGradient id="gradFacture" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(170, 60%, 45%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(170, 60%, 45%)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradEncaisse" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(210, 70%, 15%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(210, 70%, 15%)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="gradDepenses" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(350, 65%, 55%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(350, 65%, 55%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                <Tooltip formatter={(value: number) => formatCurrency(value)} contentStyle={{ borderRadius: "var(--radius)", border: "1px solid hsl(var(--border))" }} />
                <Legend />
                <Area type="monotone" dataKey="facturé" stroke="hsl(170, 60%, 45%)" fill="url(#gradFacture)" strokeWidth={2} name="Facturé" />
                <Area type="monotone" dataKey="encaissé" stroke="hsl(210, 70%, 15%)" fill="url(#gradEncaisse)" strokeWidth={2} name="Encaissé" />
                <Area type="monotone" dataKey="dépenses" stroke="hsl(350, 65%, 55%)" fill="url(#gradDepenses)" strokeWidth={2} name="Dépenses" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      {/* Profitability chart */}
      {profitabilityData.length > 0 && (
        <Card>
          <CardHeader><CardTitle className="text-sm font-medium">Rentabilité par client</CardTitle></CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profitabilityData.slice(0, 10)} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <Tooltip formatter={(value: number) => formatCurrency(value)} contentStyle={{ borderRadius: "var(--radius)", border: "1px solid hsl(var(--border))" }} />
                  <Bar dataKey="revenue" fill="hsl(170, 60%, 45%)" name="Revenus" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="cost" fill="hsl(210, 70%, 15%)" name="Coût" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>
      )}

      <div className="grid gap-4 md:grid-cols-2">
        {/* Revenue by service */}
        {serviceData.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-sm font-medium">Revenus par type de mandat</CardTitle></CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={serviceData} cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={2} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                      {serviceData.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Expenses by category */}
        {expenseCategoryData.length > 0 && (
          <Card>
            <CardHeader><CardTitle className="text-sm font-medium">Dépenses par catégorie</CardTitle></CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={expenseCategoryData} cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={2} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                      {expenseCategoryData.map((_, i) => <Cell key={i} fill={COLORS[(i + 3) % COLORS.length]} />)}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Write-off table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" /> Write-offs / Non facturé
          </CardTitle>
        </CardHeader>
        <CardContent>
          {writeOffData.length === 0 ? (
            <p className="text-sm text-muted-foreground py-4 text-center">Aucune donnée pour cette période</p>
          ) : (
            <div className="max-h-64 overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead className="text-right">Facturable</TableHead>
                    <TableHead className="text-right">Facturé</TableHead>
                    <TableHead className="text-right">Write-off</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {writeOffData.map((c, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-medium">{c.name}</TableCell>
                      <TableCell className="text-right text-sm">{formatCurrency(c.billableValue)}</TableCell>
                      <TableCell className="text-right text-sm">{formatCurrency(c.invoicedTotal)}</TableCell>
                      <TableCell className="text-right">
                        <Badge variant={c.writeOffPct > 20 ? "destructive" : "outline"} className="text-xs">{c.writeOffPct.toFixed(0)}%</Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* AI Financial Advisor */}
      <FinancialAdvisor financialData={aiData} />
    </div>
  );
}
