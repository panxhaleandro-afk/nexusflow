import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarClock, Plus, Search } from "lucide-react";
import AssigneeSelect from "@/components/AssigneeSelect";
import ClientPicker from "@/components/ClientPicker";
import DocumentFollowUp from "@/components/DocumentFollowUp";
import { TimerButton } from "@/components/TimerControls";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ToastAction } from "@/components/ui/toast";
import { useAuth } from "@/contexts/AuthContext";
import { useClients } from "@/hooks/useClients";
import { useDeadlineMinutes, useOpenDeadlines, useUpdateDeadline } from "@/hooks/useDeadlines";
import { useFirmScope } from "@/hooks/useFirm";
import { useCreateTask, useOpenTasks, useUpdateTask } from "@/hooks/useTasks";
import { useToast } from "@/hooks/use-toast";
import { STATUS_META, TASK_STATUS_LABELS, WORKFLOW, normalizeStatus, statusChange, type WorkflowStatus } from "@/lib/deadlineStatus";
import { formatMinutes, GROUP_LABELS, groupWork, responsible, type WorkGroup, type WorkItem } from "@/lib/myWork";
import { cn } from "@/lib/utils";
import { addDays } from "../../supabase/functions/_shared/recurrence";

const PAGE = 50;

export default function MyWork() {
  const { user } = useAuth();
  const me = user?.id ?? "";
  const { nameOf } = useFirmScope();
  const [horizon, setHorizon] = useState(30);
  const [person, setPerson] = useState("me");
  const [search, setSearch] = useState("");
  const today = format(new Date(), "yyyy-MM-dd");
  const until = addDays(today, horizon);
  const deadlines = useOpenDeadlines(until);
  const tasks = useOpenTasks();

  const items = useMemo<WorkItem[]>(() => [
    ...(deadlines.data ?? []).filter((d) => !d.client_id || d.clients?.status === "active").map((d): WorkItem => ({
      kind: "deadline", id: d.id, title: d.title, due: d.due_date, status: d.status, clientId: d.client_id, clientName: d.clients?.company_name ?? null,
      assignedTo: d.assigned_to, createdBy: d.created_by, deadlineId: d.id, parentTitle: null,
    })),
    ...(tasks.data ?? []).map((t): WorkItem => ({
      kind: "task", id: t.id, title: t.title, due: t.due_date ?? t.deadlines?.due_date ?? null, status: t.status, clientId: t.client_id, clientName: t.clients?.company_name ?? null,
      assignedTo: t.assigned_to, createdBy: t.created_by, deadlineId: t.deadline_id, parentTitle: t.deadlines?.title ?? null,
    })),
  ], [deadlines.data, tasks.data]);

  const people = [...new Set(items.map(responsible))].filter((id) => id !== me);
  const query = search.trim().toLowerCase();
  const groups = groupWork(items.filter((item) =>
    (person === "all" || responsible(item) === (person === "me" ? me : person))
    && (!item.due || item.due <= until)
    && (!query || `${item.clientName ?? ""} ${item.title} ${item.parentTitle ?? ""}`.toLowerCase().includes(query)),
  ), today);
  const { data: minutes } = useDeadlineMinutes(useMemo(() => (deadlines.data ?? []).map((d) => d.id), [deadlines.data]));
  const failed = deadlines.error ?? tasks.error;

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Mon travail</h1>
        <p className="text-sm text-muted-foreground">Vos tâches et échéances ouvertes, jusqu'au {format(parseISO(until), "d MMMM yyyy", { locale: fr })}</p>
      </div>

      <NewTaskForm />

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-48 flex-1">
          <Search className="absolute left-2.5 top-3 h-4 w-4 text-muted-foreground" />
          <Input className="pl-8" placeholder="Rechercher un client ou un titre…" aria-label="Rechercher" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        {(people.length > 0 || person !== "me") && (
          <Select value={person} onValueChange={setPerson}>
            <SelectTrigger className="w-48" aria-label="Personne"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="me">Moi</SelectItem>
              {people.map((id) => <SelectItem key={id} value={id}>{nameOf(id)}</SelectItem>)}
              <SelectItem value="all">Tout le cabinet</SelectItem>
            </SelectContent>
          </Select>
        )}
      </div>

      <DocumentFollowUp person={(id) => person === "all" || id === (person === "me" ? me : person)} search={query} />

      {failed ? (
        <Card><CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
          <span className="text-destructive">Votre travail n'a pas pu être chargé.</span>
          <Button size="sm" variant="outline" onClick={() => { deadlines.refetch(); tasks.refetch(); }}>Réessayer</Button>
        </CardContent></Card>
      ) : deadlines.isLoading || tasks.isLoading ? (
        <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
      ) : groups.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">{query ? "Aucun résultat." : "Rien à faire pour cette période."}</p>
      ) : (
        groups.map((group) => <Group key={group.key} group={group.key} items={group.items} today={today} minutes={minutes} />)
      )}

      {!failed && <div className="text-center"><Button variant="ghost" onClick={() => setHorizon(horizon + 30)}>Afficher 30 jours de plus</Button></div>}
    </div>
  );
}

function NewTaskForm() {
  const { user } = useAuth();
  const { data: clients = [] } = useClients();
  const createTask = useCreateTask();
  const { toast } = useToast();
  const [title, setTitle] = useState("");
  const [clientId, setClientId] = useState("");
  const [due, setDue] = useState("");
  const [assignee, setAssignee] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    try {
      await createTask.mutateAsync({ title: title.trim(), client_id: clientId || null, due_date: due || null, assigned_to: assignee || null });
      setTitle("");
    } catch (err) {
      toast({ title: "Tâche non créée", description: (err as Error).message, variant: "destructive" });
    }
  };
  return (
    <Card><CardContent className="p-4">
      <form onSubmit={submit} className="flex flex-wrap items-center gap-2">
        <Input className="min-w-52 flex-[2]" placeholder="Nouvelle tâche…" aria-label="Nouvelle tâche" value={title} onChange={(e) => setTitle(e.target.value)} />
        <ClientPicker className="w-full sm:w-52" value={clientId} onChange={setClientId} clients={clients} />
        <Input type="date" className="w-44" aria-label="Date de la tâche" value={due} onChange={(e) => setDue(e.target.value)} />
        <AssigneeSelect className="h-10 text-sm" value={assignee || user?.id || ""} onChange={setAssignee} />
        <Button type="submit" className="gap-1.5" disabled={!title.trim() || createTask.isPending}><Plus className="h-4 w-4" /> Ajouter</Button>
      </form>
    </CardContent></Card>
  );
}

function Group({ group, items, today, minutes }: { group: WorkGroup; items: WorkItem[]; today: string; minutes?: Map<string, number> }) {
  const [shown, setShown] = useState(PAGE);
  return (
    <section aria-labelledby={`group-${group}`}>
      <h2 id={`group-${group}`} className={cn("mb-2 text-sm font-semibold", group === "overdue" && "text-destructive")}>
        {GROUP_LABELS[group]} <span className="font-normal text-muted-foreground">({items.length})</span>
      </h2>
      <Card><ul className="divide-y">
        {items.slice(0, shown).map((item) => <WorkRow key={item.kind + item.id} item={item} today={today} minutes={item.kind === "deadline" ? minutes?.get(item.id) : undefined} />)}
      </ul></Card>
      {items.length > shown && <Button variant="ghost" size="sm" className="mt-1" onClick={() => setShown(shown + PAGE)}>Afficher plus ({items.length - shown})</Button>}
    </section>
  );
}

function WorkRow({ item, today, minutes }: { item: WorkItem; today: string; minutes?: number }) {
  const updateTask = useUpdateTask();
  const updateDeadline = useUpdateDeadline();
  const { toast } = useToast();
  const isTask = item.kind === "task";
  const status = isTask ? item.status : normalizeStatus(item.status);
  const labels: [string, string][] = isTask ? Object.entries(TASK_STATUS_LABELS) : WORKFLOW.map((s) => [s, STATUS_META[s].label]);

  const run = async (action: Promise<unknown>) => {
    try { await action; return true; } catch (e) {
      toast({ title: "Modification impossible", description: (e as Error).message, variant: "destructive" });
      return false;
    }
  };
  const save = (value: string) => run(isTask
    ? updateTask.mutateAsync({ id: item.id, status: value as keyof typeof TASK_STATUS_LABELS })
    : updateDeadline.mutateAsync({ id: item.id, ...statusChange(null, value as WorkflowStatus) }));
  const setStatus = async (value: string) => {
    if (!(await save(value)) || !["done", "completed", "filed"].includes(value)) return;
    // The row leaves the list, so a wrong click must be easy to take back. A sent deadline first unlocks to "completed".
    const undo = async () => { if (value !== "filed" || await save("completed")) await save(status); };
    toast({ title: `${item.title} : ${labels.find(([key]) => key === value)?.[1]}`, action: <ToastAction altText="Annuler" onClick={undo}>Annuler</ToastAction> });
  };
  const assign = (assigned_to: string) => run(isTask ? updateTask.mutateAsync({ id: item.id, assigned_to }) : updateDeadline.mutateAsync({ id: item.id, assigned_to }));

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
      {isTask
        ? <Checkbox checked={false} onCheckedChange={() => setStatus("done")} aria-label={`Terminer : ${item.title}`} />
        : <CalendarClock className="h-4 w-4 shrink-0 text-muted-foreground" aria-label="Échéance" />}
      <div className="min-w-0 flex-1 basis-52">
        <p className="text-sm font-medium">{item.title}</p>
        <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {item.clientId && item.clientName && <Link className="underline-offset-2 hover:underline" to={`/clients/${item.clientId}`}>{item.clientName}</Link>}
          {item.parentTitle && <span>↳ {item.parentTitle}</span>}
          {item.due && <span className={cn(item.due < today && "font-medium text-destructive")}>{format(parseISO(item.due), "EEE d MMM yyyy", { locale: fr })}</span>}
          {!!minutes && <Badge variant="outline" className="text-[10px]">{formatMinutes(minutes)}</Badge>}
        </div>
      </div>
      <div className="flex w-full items-center gap-1.5 sm:w-auto">
        <AssigneeSelect className="min-w-0 flex-1 sm:w-36 sm:flex-none" value={responsible(item)} createdBy={item.createdBy} onChange={assign} />
        <Select value={status} onValueChange={setStatus}>
          <SelectTrigger className="h-8 min-w-0 flex-1 text-xs sm:w-36 sm:flex-none" aria-label={`Statut : ${item.title}`}><SelectValue /></SelectTrigger>
          <SelectContent>{labels.map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
        </Select>
        <TimerButton item={{ title: item.title, clientId: item.clientId, taskId: isTask ? item.id : undefined, deadlineId: item.deadlineId }} />
      </div>
    </li>
  );
}
