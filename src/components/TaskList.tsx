import { useState } from "react";
import { useTasks, useCreateTask, useUpdateTask, useDeleteTask } from "@/hooks/useTasks";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, GripVertical } from "lucide-react";
import TaskDocumentsPopover from "@/components/TaskDocumentsPopover";

const statusColors: Record<string, string> = {
  todo: "bg-muted text-muted-foreground",
  in_progress: "bg-blue-100 text-blue-700",
  done: "bg-green-100 text-green-700",
  blocked: "bg-red-100 text-red-700",
};

export default function TaskList({ deadlineId, clientId }: { deadlineId: string; clientId?: string }) {
  const { data: tasks = [], isLoading } = useTasks(deadlineId);
  const createTask = useCreateTask();
  const updateTask = useUpdateTask();
  const deleteTask = useDeleteTask();
  const { toast } = useToast();
  const [newTitle, setNewTitle] = useState("");

  const handleAdd = async () => {
    if (!newTitle.trim()) return;
    try {
      await createTask.mutateAsync({ deadline_id: deadlineId, title: newTitle.trim(), client_id: clientId });
      setNewTitle("");
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleToggle = async (task: any) => {
    const newStatus = task.status === "done" ? "todo" : "done";
    try {
      await updateTask.mutateAsync({ id: task.id, deadline_id: deadlineId, status: newStatus });
    } catch {
      toast({ title: "Error updating task", variant: "destructive" });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteTask.mutateAsync({ id, deadline_id: deadlineId });
    } catch {
      toast({ title: "Error deleting task", variant: "destructive" });
    }
  };

  if (isLoading) return <div className="text-xs text-muted-foreground py-2">Loading tasks…</div>;

  return (
    <div className="space-y-1.5 pl-9 pr-2 pb-3">
      {tasks.map((t: any) => (
        <div key={t.id} className="flex items-center gap-2 group">
          <Checkbox
            checked={t.status === "done"}
            onCheckedChange={() => handleToggle(t)}
            className="shrink-0"
          />
          <span className={`flex-1 text-sm ${t.status === "done" ? "line-through text-muted-foreground" : ""}`}>
            {t.title}
          </span>
          <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${statusColors[t.status] || ""}`}>
            {t.status.replace("_", " ")}
          </Badge>
          <TaskDocumentsPopover taskId={t.id} clientId={t.client_id || clientId} deadlineId={deadlineId} />
          <Button
            variant="ghost"
            size="icon"
            className="h-6 w-6 opacity-0 group-hover:opacity-100 text-muted-foreground hover:text-destructive"
            onClick={() => handleDelete(t.id)}
          >
            <Trash2 className="h-3 w-3" />
          </Button>
        </div>
      ))}
      <div className="flex items-center gap-2 mt-1">
        <Input
          placeholder="Add a task…"
          value={newTitle}
          onChange={(e) => setNewTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleAdd()}
          className="h-7 text-xs"
        />
        <Button size="sm" variant="ghost" className="h-7 px-2" onClick={handleAdd} disabled={createTask.isPending}>
          <Plus className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
}
