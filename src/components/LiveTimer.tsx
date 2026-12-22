import { useEffect, useState } from "react";
import { Square, Timer, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import ClientPicker from "@/components/ClientPicker";
import { useSuggestedHourlyRate } from "@/hooks/useTimeEntries";
import { elapsedSeconds, type RunningTimer } from "@/lib/timer";

export interface TimerResult { seconds: number; clientId: string; description: string; hourlyRate: number | null }

function formatTimerDisplay(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

export default function LiveTimer({ timer, clients, saving, onChange, onStop, onDiscard }: {
  timer: RunningTimer;
  clients: { id: string; company_name: string }[];
  saving: boolean;
  onChange: (timer: RunningTimer) => void;
  onStop: (result: TimerResult) => void;
  onDiscard: () => void;
}) {
  // The interval only refreshes the display; the time itself comes from the clock.
  const [, refresh] = useState(0);
  useEffect(() => {
    const interval = setInterval(() => refresh((n) => n + 1), 1000);
    return () => clearInterval(interval);
  }, []);

  const { data: suggestedRate } = useSuggestedHourlyRate(timer.clientId);
  const rate = timer.hourlyRate ?? (suggestedRate != null ? String(suggestedRate) : "");

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="p-3 sm:p-4">
        <div className="flex flex-wrap items-center gap-2 sm:gap-4">
          <div className="flex items-center gap-3">
            <Timer className="h-5 w-5 text-primary animate-pulse" />
            <span className="text-2xl font-mono font-bold tabular-nums">{formatTimerDisplay(elapsedSeconds(timer.startedAt))}</span>
          </div>
          <Input
            placeholder="Sur quoi travaillez-vous ?" aria-label="Description"
            value={timer.description}
            onChange={(e) => onChange({ ...timer, description: e.target.value })}
            className="flex-1 min-w-40"
          />
          <ClientPicker
            className="min-w-36 flex-1 sm:w-52 sm:flex-none" value={timer.clientId} clients={clients}
            // Another client means other work, so the link to the first client's task ends.
            onChange={(clientId) => onChange({ ...timer, clientId, ...(timer.clientId && timer.clientId !== clientId ? { taskId: null, deadlineId: null } : {}) })}
          />
          <Input
            type="number" min="0" step="0.01" placeholder="€/h" aria-label="Taux horaire (€)" className="w-20 sm:w-24"
            value={rate}
            onChange={(e) => onChange({ ...timer, hourlyRate: e.target.value })}
          />
          <Button
            variant="destructive" size="icon" title="Arrêter et enregistrer" aria-label="Arrêter le chronomètre" disabled={saving}
            onClick={() => onStop({
              seconds: elapsedSeconds(timer.startedAt), clientId: timer.clientId, description: timer.description,
              hourlyRate: rate === "" ? null : Number(rate),
            })}
          >
            <Square className="h-4 w-4" />
          </Button>
          <Button variant="ghost" size="icon" title="Supprimer sans enregistrer" aria-label="Supprimer le chronomètre" disabled={saving} onClick={onDiscard}>
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
