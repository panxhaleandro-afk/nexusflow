import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { TimerProvider, useTimer } from "./TimerContext";
import { loadTimer, saveTimer } from "@/lib/timer";

const m = vi.hoisted(() => ({ create: vi.fn(), rate: vi.fn(), toast: vi.fn() }));
vi.mock("@/hooks/useTimeEntries", () => ({ useCreateTimeEntry: () => ({ mutateAsync: m.create, isPending: false }), suggestedHourlyRate: m.rate }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ user: { id: "me" } }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: m.toast }) }));

const START = new Date("2026-12-22T09:00:00Z").getTime();
let ctx: ReturnType<typeof useTimer>;
const Probe = () => { ctx = useTimer(); return null; };
const mount = () => render(<TimerProvider><Probe /></TimerProvider>);
const vat = { clientId: "c1", description: "TVA", deadlineId: "d1" };
const call = { clientId: "c2", description: "Appel", taskId: "t1", deadlineId: null };

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); m.create.mockResolvedValue({}); m.rate.mockResolvedValue(90); vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(START); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("saves the running time before it starts the next item", async () => {
  mount();
  await act(() => ctx.start(vat));
  expect(loadTimer("me")).toMatchObject({ ...vat, startedAt: START });
  vi.setSystemTime(START + 30 * 60_000);
  await act(() => ctx.start(call));
  expect(m.create).toHaveBeenCalledTimes(1);
  expect(m.create).toHaveBeenCalledWith(expect.objectContaining({ duration_minutes: 30, client_id: "c1", description: "TVA", deadline_id: "d1", task_id: null, hourly_rate: 90 }));
  expect(ctx.timer).toMatchObject({ ...call, startedAt: START + 30 * 60_000 });
});

it("keeps the running item when its time cannot be saved", async () => {
  mount();
  await act(() => ctx.start(vat));
  vi.setSystemTime(START + 60_000);
  m.create.mockRejectedValue(new Error("offline"));
  await act(() => ctx.start(call));
  expect(ctx.timer).toMatchObject({ ...vat, startedAt: START });
  expect(loadTimer("me")).toMatchObject({ startedAt: START });
});

it("does not log a wrong click", async () => {
  mount();
  await act(() => ctx.start(vat));
  vi.setSystemTime(START + 5_000);
  await act(() => ctx.start(call));
  expect(m.create).not.toHaveBeenCalled();
  expect(ctx.timer).toMatchObject(call);
});

it("saves the time without its link when the task no longer exists", async () => {
  saveTimer("me", { startedAt: START - 600_000, hourlyRate: "100", ...call });
  mount();
  m.create.mockRejectedValueOnce({ code: "42501", message: "Tâche introuvable" });
  await act(() => ctx.stop());
  expect(m.create).toHaveBeenLastCalledWith(expect.objectContaining({ duration_minutes: 10, client_id: "c2", hourly_rate: 100, task_id: null, deadline_id: null }));
  expect(ctx.timer).toBeNull();
});
