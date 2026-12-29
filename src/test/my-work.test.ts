import { describe, expect, it } from "vitest";
import { groupWork, responsible, weekDays, weekGrid, type WorkItem } from "@/lib/myWork";

const item = (over: Partial<WorkItem>): WorkItem => ({ kind: "task", id: "t", title: "T", due: null, status: "todo", clientId: null, clientName: null, assignedTo: null, createdBy: "me", deadlineId: null, parentTitle: null, ...over });

describe("my work", () => {
  it("groups by due date, week ending on Sunday", () => {
    // 2026-12-23 is a Wednesday
    const groups = groupWork(["2026-12-22", "2026-12-23", "2026-12-24", "2026-12-27", "2026-12-28", null].map((due, i) => item({ id: String(i), due })), "2026-12-23");
    expect(groups.map((g) => [g.key, g.items.map((x) => x.due)])).toEqual([
      ["overdue", ["2026-12-22"]], ["today", ["2026-12-23"]], ["week", ["2026-12-24", "2026-12-27"]], ["later", ["2026-12-28"]], ["undated", [null]],
    ]);
  });

  it("leaves out empty groups and sorts by date", () => {
    const groups = groupWork([item({ id: "b", due: "2026-12-10" }), item({ id: "a", due: "2026-12-01" })], "2026-12-23");
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map((x) => x.id)).toEqual(["a", "b"]);
  });

  it("gives unassigned work to its creator", () => {
    expect(responsible(item({}))).toBe("me");
    expect(responsible(item({ assignedTo: "colleague" }))).toBe("colleague");
  });
});

describe("week view", () => {
  it("lists Monday to Sunday, also over a year end", () => {
    expect(weekDays("2027-01-01")).toEqual(["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03"]);
    expect(weekDays("2026-12-27")[0]).toBe("2026-12-21");
  });

  it("adds up minutes per client and day", () => {
    const entry = (client_id: string | null, date: string, duration_minutes: number) => ({ client_id, date, duration_minutes, clients: client_id ? { company_name: client_id.toUpperCase() } : null });
    const grid = weekGrid([entry("b", "2026-12-21", 30), entry("a", "2026-12-21", 60), entry("a", "2026-12-21", 15), entry(null, "2026-12-23", 10), entry("a", "2026-12-28", 99)], weekDays("2026-12-23"));
    expect(grid.rows.map((r) => [r.name, r.minutes, r.total])).toEqual([
      ["A", [75, 0, 0, 0, 0, 0, 0], 75], ["B", [30, 0, 0, 0, 0, 0, 0], 30], ["Sans client", [0, 0, 10, 0, 0, 0, 0], 10],
    ]);
    expect(grid.totals).toEqual([105, 0, 10, 0, 0, 0, 0]);
    expect(grid.total).toBe(115);
  });
});
