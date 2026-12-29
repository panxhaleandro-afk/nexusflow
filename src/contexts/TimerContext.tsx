import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";
import { useCreateTimeEntry, suggestedHourlyRate } from "@/hooks/useTimeEntries";
import { useToast } from "@/hooks/use-toast";
import { elapsedSeconds, loadTimer, saveTimer, timerKey, type RunningTimer } from "@/lib/timer";

type TimerItem = Pick<RunningTimer, "clientId" | "description" | "taskId" | "deadlineId">;
interface TimerValue {
  timer: RunningTimer | null;
  saving: boolean;
  /** Saves the running time first, then starts this item. */
  start: (item?: TimerItem) => Promise<void>;
  /** `hourlyRate`: the rate on screen. Without it, the typed or suggested rate is used. */
  stop: (hourlyRate?: number | null) => Promise<void>;
  change: (timer: RunningTimer) => void;
  discard: () => void;
}

const nothing = async () => {};
const TimerContext = createContext<TimerValue>({ timer: null, saving: false, start: nothing, stop: nothing, change: () => {}, discard: () => {} });
// eslint-disable-next-line react-refresh/only-export-components
export const useTimer = () => useContext(TimerContext);

const MISCLICK_SECONDS = 30;
// Refused by a rule on the linked task or deadline: deleted, moved to another client, or no longer shared.
const LINK_REFUSED = ["42501", "23503", "23514"];

/** One running timer for the whole app, also after a reload and in other tabs. */
export function TimerProvider({ children }: { children: ReactNode }) {
  const userId = useAuth().user?.id;
  const createEntry = useCreateTimeEntry();
  const { toast } = useToast();
  const [timer, setTimer] = useState<RunningTimer | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    if (!userId) { setTimer(null); return; }
    setTimer(loadTimer(userId));
    // Follow a timer started, changed or stopped in another tab.
    const sync = (e: StorageEvent) => { if (e.key === timerKey(userId)) setTimer(loadTimer(userId)); };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [userId]);

  const update = (next: RunningTimer | null) => {
    setTimer(next);
    if (userId) saveTimer(userId, next);
  };

  const save = async (running: RunningTimer, shownRate?: number | null): Promise<boolean> => {
    const minutes = Math.max(1, Math.round(elapsedSeconds(running.startedAt) / 60));
    try {
      const hourly_rate = shownRate !== undefined ? shownRate
        : running.hourlyRate === null ? await suggestedHourlyRate(userId!, running.clientId)
        : running.hourlyRate === "" ? null : Number(running.hourlyRate);
      const entry = {
        date: format(new Date(), "yyyy-MM-dd"),
        duration_minutes: minutes,
        description: running.description || null,
        client_id: running.clientId && running.clientId !== "none" ? running.clientId : null,
        billable: true,
        hourly_rate,
        task_id: running.taskId ?? null,
        deadline_id: running.deadlineId ?? null,
      };
      let unlinked = false;
      await createEntry.mutateAsync(entry).catch((e) => {
        if (!(entry.task_id || entry.deadline_id) || !LINK_REFUSED.includes(e?.code)) throw e;
        unlinked = true;
        return createEntry.mutateAsync({ ...entry, task_id: null, deadline_id: null });
      });
      toast({
        title: `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}m enregistrées`,
        description: unlinked ? "La tâche ou l'échéance n'est plus disponible : le temps est enregistré sans lien."
          : hourly_rate === null ? "Sans taux horaire, ce temps ne sera pas facturé : ajoutez-en un." : undefined,
      });
      return true;
    } catch (e) {
      toast({ title: "Temps non enregistré", description: `Le chronomètre continue. ${(e as Error)?.message ?? ""}`, variant: "destructive" });
      return false;
    }
  };

  /** One action at a time, so a double click never saves the same time twice. */
  const once = async (action: () => Promise<void>) => {
    if (busy.current) return;
    busy.current = true;
    try { await action(); } finally { busy.current = false; }
  };

  const start: TimerValue["start"] = (item = { clientId: "", description: "" }) => once(async () => {
    if (timer && elapsedSeconds(timer.startedAt) >= MISCLICK_SECONDS && !(await save(timer))) return;
    update({ ...item, startedAt: Date.now(), hourlyRate: null });
  });
  const stop: TimerValue["stop"] = (hourlyRate) => once(async () => {
    if (timer && await save(timer, hourlyRate)) update(null);
  });

  return (
    <TimerContext.Provider value={{ timer, saving: createEntry.isPending, start, stop, change: update, discard: () => update(null) }}>
      {children}
    </TimerContext.Provider>
  );
}
