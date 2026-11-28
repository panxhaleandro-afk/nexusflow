import { ChevronLeft, ChevronRight, Lock, Unlock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { WORKFLOW, STATUS_META, normalizeStatus, nextStatus, prevStatus, isLocked, type WorkflowStatus } from "@/lib/deadlineStatus";

interface Props {
  status: string;
  onChange: (s: WorkflowStatus) => void;
  onUnlock: () => void;
}

/** 5 clickable colored pills + prev/next arrows; locked when sent to client. */
export default function DeadlineStatusStepper({ status, onChange, onUnlock }: Props) {
  const current = normalizeStatus(status);
  const locked = isLocked(status);
  const prev = prevStatus(status);
  const next = nextStatus(status);

  if (locked) {
    return (
      <div className="flex items-center gap-1 shrink-0">
        <span className={cn("inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-medium", STATUS_META.filed.className)}>
          <Lock className="h-3 w-3" /> {STATUS_META.filed.label}
        </span>
        <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1" onClick={onUnlock} aria-label="Débloquer">
          <Unlock className="h-3 w-3" /> Débloquer
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-0.5 shrink-0" role="group" aria-label="Statut">
      <Button variant="ghost" size="icon" className="h-7 w-7" disabled={!prev} onClick={() => prev && onChange(prev)} aria-label="Étape précédente">
        <ChevronLeft className="h-4 w-4" />
      </Button>
      {WORKFLOW.map((s) => (
        <button
          key={s}
          type="button"
          title={STATUS_META[s].label}
          aria-label={STATUS_META[s].label}
          aria-pressed={s === current}
          onClick={() => s !== current && onChange(s)}
          className={cn(
            "h-4 w-4 rounded-full transition-all",
            STATUS_META[s].dot,
            s === current ? "ring-2 ring-offset-1 ring-primary scale-125" : "opacity-60 hover:opacity-100",
          )}
        />
      ))}
      <span className={cn("ml-1 rounded-full border px-2 py-0.5 text-xs font-medium w-[120px] text-center", STATUS_META[current].className)}>
        {STATUS_META[current].label}
      </span>
      <Button variant="ghost" size="icon" className="h-7 w-7" disabled={!next} onClick={() => next && onChange(next)} aria-label="Étape suivante">
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  );
}
