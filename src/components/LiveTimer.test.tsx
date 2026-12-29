import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import LiveTimer from "./LiveTimer";
import { loadTimer, saveTimer, type RunningTimer } from "@/lib/timer";

const suggestion = vi.hoisted(() => ({ rate: null as number | null }));
vi.mock("@/hooks/useTimeEntries", () => ({ useSuggestedHourlyRate: () => ({ data: suggestion.rate }) }));

const START = new Date("2026-12-22T09:00:00Z").getTime();
const timer: RunningTimer = { startedAt: START, clientId: "c", description: "Conseil", hourlyRate: null };
const onStop = vi.fn(), onChange = vi.fn(), onDiscard = vi.fn();
const show = (t = timer) => render(<LiveTimer timer={t} clients={[{ id: "c", company_name: "Client" }]} saving={false} onStop={onStop} onChange={onChange} onDiscard={onDiscard} />);

beforeEach(() => { vi.clearAllMocks(); localStorage.clear(); suggestion.rate = null; vi.useFakeTimers({ toFake: ["Date", "setInterval", "clearInterval"] }); vi.setSystemTime(START); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

it("bills the full hour when the browser held back every tick", () => {
  show();
  vi.setSystemTime(START + 3600_000); // the clock moved, no interval fired
  fireEvent.click(screen.getByRole("button", { name: "Arrêter le chronomètre" }));
  expect(onStop).toHaveBeenCalledWith({ seconds: 3600, clientId: "c", description: "Conseil", hourlyRate: null });
});

it("shows the time since the start, also after a reload", () => {
  vi.setSystemTime(START + 65_000);
  show();
  expect(screen.getByText("00:01:05")).toBeInTheDocument();
  act(() => { vi.advanceTimersByTime(1000); });
  expect(screen.getByText("00:01:06")).toBeInTheDocument();
});

it("uses the client's last rate, unless the user types another one", () => {
  suggestion.rate = 95;
  const view = show();
  expect(screen.getByLabelText("Taux horaire (€)")).toHaveValue(95);
  fireEvent.click(screen.getByRole("button", { name: "Arrêter le chronomètre" }));
  expect(onStop.mock.calls[0][0].hourlyRate).toBe(95);
  view.unmount();
  show({ ...timer, hourlyRate: "120" });
  fireEvent.click(screen.getByRole("button", { name: "Arrêter le chronomètre" }));
  expect(onStop.mock.calls[1][0].hourlyRate).toBe(120);
});

it("keeps a running timer per user, and ignores damaged data", () => {
  saveTimer("me", timer);
  expect(loadTimer("me")).toEqual(timer);
  expect(loadTimer("someone-else")).toBeNull();
  saveTimer("me", null);
  expect(loadTimer("me")).toBeNull();
  localStorage.setItem("nexusflow_timer:me", "{oops");
  expect(loadTimer("me")).toBeNull();
});
