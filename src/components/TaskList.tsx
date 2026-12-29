import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import AssigneeSelect from "@/components/AssigneeSelect";
import TaskDocumentsPopover from "@/components/TaskDocumentsPopover";
import { TimerButton } from "@/components/TimerControls";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useFirmScope } from "@/hooks/useFirm";
import { useTasks, useCreateTask, useUpdateTask, useDeleteTask } from "@/hooks/useTasks";
import { useToast } from "@/hooks/use-toast";
import { TASK_STATUS_LABELS } from "@/lib/deadlineStatus";

type TaskStatus = keyof typeof TASK_STATUS_LABELS;

export default function TaskList({ deadlineId, clientId, assignee }: {
  deadlineId: string;
  clientId?: string;
  /** Who does the deadline: new tasks start with the same person. */
  assignee: string;
}) {
  const { data: tasks = [], isLoading, error } = useTasks(deadlineId);
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const { manages } = useFirmScope();
  const { toast } = useToast();
  const [newTitle, setNewTitle] = useState("");

  const run = async (action: Promise<unknown>) => {
    try { await action; return true; } catch (e) {
      toast({ title: "Modification impossible", description: (e as Error).message, variant: "destructive" });
      return false;
    }
  };
  const handleAdd = async () => {
    if (!newTitle.trim()) return;
    if (await run(createTask.mutateAsync({ deadline_id: deadlineId, title: newTitle.trim(), client_id: clientId, assigned_to: assignee }))) setNewTitle("");
  };

  if (isLoading) return <div className="px-4 py-2 text-xs text-muted-foreground">Chargement des tâches…</div>;
  if (error) return <div className="px-4 py-2 text-xs text-destructive">Les tâches n'ont pas pu être chargées.</div>;

  return (
    <div className="space-y-1.5 px-4 pb-3 sm:pl-9">
      {tasks.map((t) => (
        <div key={t.id} className="flex flex-wrap items-center gap-2">
          <Checkbox
            checked={t.status === "done"} aria-label={`Terminer : ${t.title}`} className="shrink-0"
            onCheckedChange={() => run(updateTask.mutateAsync({ id: t.id, status: t.status === "done" ? "todo" : "done" }))}
          />
          <span className={`min-w-40 flex-1 text-sm ${t.status === "done" ? "line-through text-muted-foreground" : ""}`}>{t.title}</span>
          <Input
            type="date" className="h-8 w-36 text-xs" aria-label={`Date : ${t.title}`} title="Sans date, la tâche suit l'échéance"
            defaultValue={t.due_date ?? ""} key={t.due_date}
            // Saved when leaving the field: a date being typed is not complete yet.
            onBlur={(e) => e.target.value !== (t.due_date ?? "") && run(updateTask.mutateAsync({ id: t.id, due_date: e.target.value || null }))}
          />
          <AssigneeSelect value={t.assigned_to ?? t.created_by} createdBy={t.created_by} onChange={(assigned_to) => run(updateTask.mutateAsync({ id: t.id, assigned_to }))} />
          <Select value={t.status} onValueChange={(status) => run(updateTask.mutateAsync({ id: t.id, status: status as TaskStatus }))}>
            <SelectTrigger className="h-8 w-28 text-xs" aria-label={`Statut : ${t.title}`}><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(TASK_STATUS_LABELS).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
          </Select>
          <TimerButton item={{ title: t.title, clientId: t.client_id, taskId: t.id, deadlineId }} />
          <TaskDocumentsPopover taskId={t.id} clientId={t.client_id || clientId} deadlineId={deadlineId} />
          {manages(t.created_by) && (
            <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" aria-label={`Supprimer : ${t.title}`} onClick={() => run(deleteTask.mutateAsync(t.id))}>
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          )}
        </div>
      ))}
      <div className="mt-1 flex items-center gap-2">
        <Input
          placeholder="Ajouter une tâche…" aria-label="Ajouter une tâche" className="h-8 text-xs"
          value={newTitle} onChange={(e) => setNewTitle(e.target.value)} onKeyDown={(e) => e.key === "Enter" && handleAdd()}
        />
        <Button size="sm" variant="ghost" className="h-8 px-2" aria-label="Ajouter la tâche" onClick={handleAdd} disabled={createTask.isPending}><Plus className="h-3.5 w-3.5" /></Button>
      </div>
    </div>
  );
}
