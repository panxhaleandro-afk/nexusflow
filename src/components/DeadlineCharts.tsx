import { useMemo, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";
import { startOfMonth, endOfMonth, startOfQuarter, endOfQuarter, startOfYear, endOfYear, isWithinInterval, subMonths, subQuarters, subYears } from "date-fns";

const statusLabels: Record<string, string> = {
  pending: "Pending",
  in_progress: "In Progress",
  completed: "Completed",
  overdue: "Overdue",
  documents_requested: "Docs Requested",
  documents_received: "Docs Received",
  prepared: "Prepared",
  under_review: "Under Review",
  filed: "Filed",
};

const categoryLabels: Record<string, string> = {
  vat_return: "VAT",
  income_tax: "Income Tax",
  corporate_tax: "Corp. Tax",
  annual_accounts: "Annual Acc.",
  payroll: "Payroll",
  social_contributions: "Social Contr.",
  advance_payment: "Advance Pmt",
  other: "Other",
};

const STATUS_COLORS = [
  "hsl(210, 70%, 15%)",
  "hsl(170, 60%, 45%)",
  "hsl(142, 60%, 45%)",
  "hsl(0, 84%, 60%)",
  "hsl(45, 80%, 55%)",
  "hsl(210, 20%, 65%)",
  "hsl(280, 50%, 55%)",
  "hsl(200, 60%, 50%)",
  "hsl(20, 70%, 55%)",
];

type PeriodFilter = "all" | "month" | "quarter" | "year" | "prev_month" | "prev_quarter" | "prev_year";

const periodLabels: Record<PeriodFilter, string> = {
  all: "Toutes les périodes",
  month: "Ce mois-ci",
  quarter: "Ce trimestre",
  year: "Cette année",
  prev_month: "Mois précédent",
  prev_quarter: "Trimestre précédent",
  prev_year: "Année précédente",
};

function getDateRange(period: PeriodFilter): { start: Date; end: Date } | null {
  if (period === "all") return null;
  const now = new Date();
  switch (period) {
    case "month": return { start: startOfMonth(now), end: endOfMonth(now) };
    case "quarter": return { start: startOfQuarter(now), end: endOfQuarter(now) };
    case "year": return { start: startOfYear(now), end: endOfYear(now) };
    case "prev_month": { const d = subMonths(now, 1); return { start: startOfMonth(d), end: endOfMonth(d) }; }
    case "prev_quarter": { const d = subQuarters(now, 1); return { start: startOfQuarter(d), end: endOfQuarter(d) }; }
    case "prev_year": { const d = subYears(now, 1); return { start: startOfYear(d), end: endOfYear(d) }; }
  }
}

interface DeadlineChartsProps {
  deadlines: any[];
}

export function DeadlineCharts({ deadlines }: DeadlineChartsProps) {
  const [period, setPeriod] = useState<PeriodFilter>("all");

  const filtered = useMemo(() => {
    const range = getDateRange(period);
    if (!range) return deadlines;
    return deadlines.filter((d) => {
      const due = new Date(d.due_date + "T00:00:00");
      return isWithinInterval(due, range);
    });
  }, [deadlines, period]);

  const { statusData, categoryData } = useMemo(() => {
    const statusMap: Record<string, number> = {};
    const categoryMap: Record<string, Record<string, number>> = {};

    for (const d of filtered) {
      const st = d.status || "pending";
      statusMap[st] = (statusMap[st] || 0) + 1;
      const cat = d.category || "other";
      if (!categoryMap[cat]) categoryMap[cat] = {};
      categoryMap[cat][st] = (categoryMap[cat][st] || 0) + 1;
    }

    const statusData = Object.entries(statusMap)
      .map(([name, value]) => ({ name: statusLabels[name] || name, value }))
      .sort((a, b) => b.value - a.value);

    const allStatuses = [...new Set(filtered.map((d: any) => d.status || "pending"))];
    const categoryData = Object.entries(categoryMap).map(([cat, statuses]) => ({
      category: categoryLabels[cat] || cat,
      ...Object.fromEntries(
        allStatuses.map((s) => [statusLabels[s] || s, statuses[s] || 0])
      ),
    }));

    return { statusData, categoryData };
  }, [filtered]);

  if (deadlines.length === 0) return null;

  const statuses = [...new Set(filtered.map((d: any) => d.status || "pending"))];

  return (
    <div className="space-y-4">
      {/* Period filter */}
      <div className="flex items-center gap-3">
        <span className="text-sm font-medium text-muted-foreground">Période :</span>
        <Select value={period} onValueChange={(v) => setPeriod(v as PeriodFilter)}>
          <SelectTrigger className="w-[220px]">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {(Object.entries(periodLabels) as [PeriodFilter, string][]).map(([value, label]) => (
              <SelectItem key={value} value={value}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        {period !== "all" && (
          <span className="text-xs text-muted-foreground">
            {filtered.length} deadline{filtered.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Deadlines par statut</CardTitle>
          </CardHeader>
          <CardContent>
            {filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-16">Aucune deadline pour cette période</p>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <PieChart>
                  <Pie
                    data={statusData}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={90}
                    paddingAngle={2}
                    dataKey="value"
                    nameKey="name"
                    label={({ name, value }) => `${name}: ${value}`}
                    labelLine={false}
                  >
                    {statusData.map((_, i) => (
                      <Cell key={i} fill={STATUS_COLORS[i % STATUS_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Deadlines par catégorie & statut</CardTitle>
          </CardHeader>
          <CardContent>
            {filtered.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-16">Aucune deadline pour cette période</p>
            ) : (
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={categoryData} margin={{ top: 5, right: 10, left: -10, bottom: 5 }}>
                  <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  {statuses.map((s, i) => (
                    <Bar
                      key={s}
                      dataKey={statusLabels[s] || s}
                      stackId="a"
                      fill={STATUS_COLORS[i % STATUS_COLORS.length]}
                      radius={i === statuses.length - 1 ? [2, 2, 0, 0] : undefined}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
