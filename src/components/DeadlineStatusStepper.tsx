import { ChevronLeft, ChevronRight, Lock, Unlock, Check } from "lucide-react";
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
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn("inline-flex min-h-10 items-center gap-2 rounded-full border px-4 py-2 text-sm font-semibold shadow-sm", STATUS_META.filed.className)}>
          <Lock className="h-4 w-4" /> {STATUS_META.filed.label}
        </span>
        <Button variant="outline" size="sm" className="h-10 px-3 text-sm gap-2" onClick={onUnlock} aria-label="Débloquer">
          <Unlock className="h-4 w-4" /> Débloquer
        </Button>
      </div>
    );
  }

  return (
    <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0" role="group" aria-label="Statut">
      <Button variant="ghost" size="icon" className="h-10 w-10" disabled={!prev} onClick={() => prev && onChange(prev)} aria-label="Étape précédente">
        <ChevronLeft className="h-5 w-5" />
      </Button>
      {WORKFLOW.map((s) => (
        <Button variant="ghost" size="icon"
          key={s}
          type="button"
          title={STATUS_META[s].label}
          aria-label={STATUS_META[s].label}
          aria-pressed={s === current}
          onClick={() => s !== current && onChange(s)}
          className={cn(
            "h-9 w-9 shrink-0 rounded-full p-0 shadow-sm transition-transform hover:scale-110 motion-reduce:transform-none",
            STATUS_META[s].dot,
            s === "pending" ? "text-workflow-pending-foreground" : s === "in_progress" ? "text-workflow-progress-foreground" : s === "documents_received" ? "text-workflow-received-foreground" : s === "completed" ? "text-workflow-completed-foreground" : "text-workflow-filed-foreground",
            s === current ? "ring-2 ring-offset-2 ring-offset-background ring-primary" : "hover:ring-2 hover:ring-offset-2 hover:ring-border",
          )}
        >{s === current && <Check className="h-5 w-5" />}</Button>
      ))}
      <span className={cn("inline-flex h-10 w-[160px] max-w-full items-center justify-center rounded-full border px-3 text-sm font-semibold shadow-sm", STATUS_META[current].className)}>
        {STATUS_META[current].label}
      </span>
      <Button variant="ghost" size="icon" className="h-10 w-10" disabled={!next} onClick={() => next && onChange(next)} aria-label="Étape suivante">
        <ChevronRight className="h-5 w-5" />
      </Button>
    </div>
  );
}
