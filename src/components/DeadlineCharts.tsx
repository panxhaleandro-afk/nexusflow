import { useMemo } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { BarChart, Bar, XAxis, YAxis, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from "recharts";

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
  "hsl(210, 70%, 15%)",   // primary
  "hsl(170, 60%, 45%)",   // accent
  "hsl(142, 60%, 45%)",   // green
  "hsl(0, 84%, 60%)",     // destructive
  "hsl(45, 80%, 55%)",    // amber
  "hsl(210, 20%, 65%)",   // muted
  "hsl(280, 50%, 55%)",   // purple
  "hsl(200, 60%, 50%)",   // blue
  "hsl(20, 70%, 55%)",    // orange
];

interface DeadlineChartsProps {
  deadlines: any[];
}

export function DeadlineCharts({ deadlines }: DeadlineChartsProps) {
  const { statusData, categoryData } = useMemo(() => {
    const statusMap: Record<string, number> = {};
    const categoryMap: Record<string, Record<string, number>> = {};

    for (const d of deadlines) {
      const st = d.status || "pending";
      statusMap[st] = (statusMap[st] || 0) + 1;

      const cat = d.category || "other";
      if (!categoryMap[cat]) categoryMap[cat] = {};
      categoryMap[cat][st] = (categoryMap[cat][st] || 0) + 1;
    }

    const statusData = Object.entries(statusMap)
      .map(([name, value]) => ({ name: statusLabels[name] || name, value }))
      .sort((a, b) => b.value - a.value);

    const allStatuses = [...new Set(deadlines.map((d: any) => d.status || "pending"))];
    const categoryData = Object.entries(categoryMap).map(([cat, statuses]) => ({
      category: categoryLabels[cat] || cat,
      ...Object.fromEntries(
        allStatuses.map((s) => [statusLabels[s] || s, statuses[s] || 0])
      ),
    }));

    return { statusData, categoryData, allStatuses };
  }, [deadlines]);

  if (deadlines.length === 0) return null;

  const statuses = [...new Set(deadlines.map((d: any) => d.status || "pending"))];

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Deadlines by Status</CardTitle>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Deadlines by Category & Status</CardTitle>
        </CardHeader>
        <CardContent>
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
        </CardContent>
      </Card>
    </div>
  );
}
