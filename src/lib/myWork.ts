import { addDays } from "../../supabase/functions/_shared/recurrence";

export interface WorkItem {
  kind: "task" | "deadline";
  id: string;
  title: string;
  /** A task without its own date follows its deadline. */
  due: string | null;
  status: string;
  clientId: string | null;
  clientName: string | null;
  assignedTo: string | null;
  createdBy: string;
  /** The deadline time is booked on: the item itself, or the task's parent. */
  deadlineId: string | null;
  parentTitle: string | null;
}

export type WorkGroup = "overdue" | "today" | "week" | "later" | "undated";
export const GROUP_LABELS: Record<WorkGroup, string> = {
  overdue: "En retard", today: "Aujourd'hui", week: "Cette semaine", later: "Plus tard", undated: "Sans date",
};

/** Unassigned work belongs to the person who created it. */
export const responsible = (item: Pick<WorkItem, "assignedTo" | "createdBy">) => item.assignedTo ?? item.createdBy;

/** Monday to Sunday of the week that contains `date`. */
export function weekDays(date: string): string[] {
  const weekday = (new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7;
  return Array.from({ length: 7 }, (_, i) => addDays(date, i - weekday));
}

export function groupWork(items: WorkItem[], today: string): { key: WorkGroup; items: WorkItem[] }[] {
  const sunday = weekDays(today)[6];
  const groupOf = (due: string | null): WorkGroup => !due ? "undated" : due < today ? "overdue" : due === today ? "today" : due <= sunday ? "week" : "later";
  const sorted = [...items].sort((a, b) => (a.due ?? "").localeCompare(b.due ?? "") || a.title.localeCompare(b.title));
  return (Object.keys(GROUP_LABELS) as WorkGroup[])
    .map((key) => ({ key, items: sorted.filter((item) => groupOf(item.due) === key) }))
    .filter((group) => group.items.length > 0);
}

interface GridEntry { client_id: string | null; date: string; duration_minutes: number; clients?: { company_name: string } | null }
export interface WeekRow { clientId: string | null; name: string; minutes: number[]; total: number }

export function weekGrid(entries: GridEntry[], days: string[]): { rows: WeekRow[]; totals: number[]; total: number } {
  const rows = new Map<string | null, WeekRow>();
  for (const entry of entries) {
    const day = days.indexOf(entry.date);
    if (day < 0) continue;
    const row = rows.get(entry.client_id) ?? { clientId: entry.client_id, name: entry.clients?.company_name ?? "Sans client", minutes: days.map(() => 0), total: 0 };
    row.minutes[day] += entry.duration_minutes;
    row.total += entry.duration_minutes;
    rows.set(entry.client_id, row);
  }
  const list = [...rows.values()].sort((a, b) => Number(a.clientId === null) - Number(b.clientId === null) || a.name.localeCompare(b.name));
  const totals = days.map((_, day) => list.reduce((sum, row) => sum + row.minutes[day], 0));
  return { rows: list, totals, total: totals.reduce((a, b) => a + b, 0) };
}

export const formatMinutes = (minutes: number) => `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m`;
