import { useMemo, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from "recharts";
import { startOfMonth, startOfQuarter, startOfYear, isAfter, parseISO, format } from "date-fns";
import { AlertTriangle, TrendingUp, TrendingDown, FileDown } from "lucide-react";

interface BillingAnalyticsProps {
  invoices: any[];
  timeEntries: any[];
}

type Period = "month" | "quarter" | "year" | "all";

const COLORS = [
  "hsl(170, 60%, 45%)", // accent
  "hsl(210, 70%, 15%)", // primary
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

export default function BillingAnalytics({ invoices, timeEntries }: BillingAnalyticsProps) {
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

  const totalRevenue = profitabilityData.reduce((s, c) => s + c.revenue, 0);
  const totalCost = profitabilityData.reduce((s, c) => s + c.cost, 0);
  const totalMargin = totalRevenue - totalCost;

  return (
    <div className="space-y-6">
      {/* Period selector */}
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-semibold text-foreground">Analyse facturation</h2>
        <Select value={period} onValueChange={(v) => setPeriod(v as Period)}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="month">Ce mois</SelectItem>
            <SelectItem value="quarter">Ce trimestre</SelectItem>
            <SelectItem value="year">Cette année</SelectItem>
            <SelectItem value="all">Tout</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Summary KPIs */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
              <TrendingUp className="h-4 w-4" /> Revenus encaissés
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(totalRevenue)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">Coût temps</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(totalCost)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground flex items-center gap-1">
              {totalMargin >= 0 ? <TrendingUp className="h-4 w-4 text-green-600" /> : <TrendingDown className="h-4 w-4 text-destructive" />}
              Marge
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className={`text-2xl font-bold ${totalMargin >= 0 ? "text-green-600" : "text-destructive"}`}>
              {formatCurrency(totalMargin)}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Profitability chart */}
      {profitabilityData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">Rentabilité par client</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={profitabilityData.slice(0, 10)} margin={{ top: 5, right: 20, left: 10, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} className="fill-muted-foreground" />
                  <Tooltip
                    formatter={(value: number) => formatCurrency(value)}
                    contentStyle={{ borderRadius: "var(--radius)", border: "1px solid hsl(var(--border))" }}
                  />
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
            <CardHeader>
              <CardTitle className="text-sm font-medium">Revenus par type de mandat</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={serviceData} cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={2} dataKey="value" label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}>
                      {serviceData.map((_, i) => (
                        <Cell key={i} fill={COLORS[i % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value: number) => formatCurrency(value)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        )}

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
                          <Badge variant={c.writeOffPct > 20 ? "destructive" : "outline"} className="text-xs">
                            {c.writeOffPct.toFixed(0)}%
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
