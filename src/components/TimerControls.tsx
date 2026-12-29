import { Play, Square } from "lucide-react";
import LiveTimer from "@/components/LiveTimer";
import { Button } from "@/components/ui/button";
import { useTimer } from "@/contexts/TimerContext";
import { useClients } from "@/hooks/useClients";
import { cn } from "@/lib/utils";

/** The running timer, on top of every page. */
export function TimerBar() {
  const { timer, saving, change, stop, discard } = useTimer();
  const { data: clients = [] } = useClients();
  if (!timer) return null;
  return (
    <div className="z-20 bg-background sm:sticky sm:top-0 px-4 py-2 shadow-sm sm:px-6">
      <LiveTimer timer={timer} clients={clients} saving={saving} onChange={change} onStop={(result) => stop(result.hourlyRate)} onDiscard={discard} />
    </div>
  );
}

/** Starts the timer on a task or deadline; stops it when that item is running. */
export function TimerButton({ item }: { item: { title: string; clientId: string | null; taskId?: string; deadlineId: string | null } }) {
  const { timer, saving, start, stop } = useTimer();
  const running = !!timer && (item.taskId ? timer.taskId === item.taskId : !timer.taskId && !!item.deadlineId && timer.deadlineId === item.deadlineId);
  return (
    <Button
      type="button" variant="ghost" size="icon" disabled={saving}
      className={cn("h-8 w-8 shrink-0", running ? "text-destructive hover:text-destructive" : "text-primary hover:text-primary")}
      title={running ? "Arrêter et enregistrer" : "Démarrer le chronomètre"}
      aria-label={`${running ? "Arrêter le chronomètre" : "Démarrer le chronomètre"} : ${item.title}`}
      onClick={() => running ? stop() : start({ clientId: item.clientId ?? "", description: item.title, taskId: item.taskId ?? null, deadlineId: item.deadlineId })}
    >
      {running ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
    </Button>
  );
}
