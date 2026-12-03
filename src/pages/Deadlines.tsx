import { useState, useRef } from "react";
import { FeatureGate } from "@/components/FeatureGate";
import { useDeadlines, useCreateDeadline, useUpdateDeadline, useDeleteDeadline } from "@/hooks/useDeadlines";
import { useClients } from "@/hooks/useClients";
import { useObligationTypes } from "@/hooks/useObligationTypes";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { format, isSameDay, isBefore, startOfDay, startOfMonth, endOfMonth, eachDayOfInterval, getDay, addMonths, subMonths, isToday } from "date-fns";
import { Plus, CalendarIcon, List, Trash2, CheckCircle2, Clock, AlertTriangle, Circle, Paperclip, FileText, Upload, Mail, Copy, Loader2, ChevronDown, ChevronRight, ListTodo, Download } from "lucide-react";
import { cn, parseLocalDate } from "@/lib/utils";
import { Constants } from "@/integrations/supabase/types";
import type { Database } from "@/integrations/supabase/types";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import EmailComposer from "@/components/EmailComposer";
import { useTaskCounts } from "@/hooks/useTasks";
import TaskList from "@/components/TaskList";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import IntervatExportDialog from "@/components/IntervatExportDialog";
import VatImportDialog from "@/components/VatImportDialog";
import DeadlineStatusStepper from "@/components/DeadlineStatusStepper";
import DeadlineDocuments from "@/components/DeadlineDocuments";
import { WORKFLOW, STATUS_META, normalizeStatus, isDone, isLocked, canTransition, statusAfterDocument } from "@/lib/deadlineStatus";

interface VatEmailSuggestion {
  case71: number;
  case72: number;
  period: string;
  suggestedEmail: string;
  emailSubject: string;
  clientEmail: string;
  /** The deadline that triggered this suggestion */
  sourceDeadline?: any;
}

type DeadlineCategory = Database["public"]["Enums"]["deadline_category"];
type DeadlinePriority = Database["public"]["Enums"]["deadline_priority"];
type DeadlineStatus = Database["public"]["Enums"]["deadline_status"];

const categoryLabels: Record<DeadlineCategory, string> = {
  vat_return: "VAT Return",
  income_tax: "Income Tax",
  corporate_tax: "Corporate Tax",
  annual_accounts: "Annual Accounts",
  payroll: "Payroll",
  social_contributions: "Social Contributions",
  advance_payment: "Advance Payment",
  other: "Other",
};

const priorityColors: Record<DeadlinePriority, string> = {
  low: "bg-muted text-muted-foreground",
  medium: "bg-blue-100 text-blue-700",
  high: "bg-orange-100 text-orange-700",
  urgent: "bg-red-100 text-red-700",
};

const statusIcons: Record<DeadlineStatus, typeof Circle> = {
  pending: Clock,
  in_progress: Circle,
  documents_requested: Mail,
  documents_received: FileText,
  prepared: CheckCircle2,
  under_review: Clock,
  filed: CheckCircle2,
  completed: CheckCircle2,
  overdue: AlertTriangle,
};

const statusLabels: Record<DeadlineStatus, string> = {
  pending: "Pending",
  in_progress: "In Progress",
  documents_requested: "Docs Requested",
  documents_received: "Docs Received",
  prepared: "Prepared",
  under_review: "Under Review",
  filed: "Filed",
  completed: "Completed",
  overdue: "Overdue",
};

function AddDeadlineDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const createDeadline = useCreateDeadline();
  const { data: clients = [] } = useClients();
  const { data: obligationTypes = [] } = useObligationTypes();
  const { toast } = useToast();
  const [date, setDate] = useState<Date>();
  const [selectedObligation, setSelectedObligation] = useState<string>("custom");
  const [form, setForm] = useState({
    title: "",
    description: "",
    category: "other" as DeadlineCategory,
    priority: "medium" as DeadlinePriority,
    client_id: "" as string,
    recurring: false,
    recurrence_interval: "",
    obligation_type_id: null as string | null,
  });

  const update = (field: string, value: any) => setForm((p) => ({ ...p, [field]: value }));

  const handleObligationChange = (value: string) => {
    setSelectedObligation(value);
    if (value === "custom") {
      update("obligation_type_id", null);
      return;
    }
    const ob = obligationTypes.find((o) => o.id === value);
    if (ob) {
      setForm((p) => ({
        ...p,
        title: ob.name,
        description: ob.description || "",
        category: ob.category as DeadlineCategory,
        obligation_type_id: ob.id,
        recurring: ob.frequency !== "once",
        recurrence_interval: ob.frequency === "once" ? "" : ob.frequency,
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date) {
      toast({ title: "Please select a due date", variant: "destructive" });
      return;
    }
    try {
      await createDeadline.mutateAsync({
        ...form,
        client_id: form.client_id || null,
        due_date: format(date, "yyyy-MM-dd"),
        recurrence_interval: form.recurring ? form.recurrence_interval : null,
      });
      toast({ title: "Deadline created" });
      onOpenChange(false);
      setForm({ title: "", description: "", category: "other", priority: "medium", client_id: "", recurring: false, recurrence_interval: "", obligation_type_id: null });
      setSelectedObligation("custom");
      setDate(undefined);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  // Group obligation types by category for nicer display
  const groupedObligations = obligationTypes.reduce((acc: Record<string, any[]>, ob: any) => {
    const cat = categoryLabels[ob.category as DeadlineCategory] || ob.category;
    if (!acc[cat]) acc[cat] = [];
    acc[cat].push(ob);
    return acc;
  }, {});

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>New Deadline</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Obligation type selector */}
          <div className="space-y-2">
            <Label>Obligation Template</Label>
            <Select value={selectedObligation} onValueChange={handleObligationChange}>
              <SelectTrigger>
                <SelectValue placeholder="Select a template or create custom…" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="custom">✏️ Custom deadline</SelectItem>
                {Object.entries(groupedObligations).map(([cat, items]) => (
                  <div key={cat}>
                    <div className="px-2 py-1.5 text-xs font-semibold text-muted-foreground">{cat}</div>
                    {items.map((ob) => (
                      <SelectItem key={ob.id} value={ob.id}>
                        {ob.name}
                        <span className="text-muted-foreground ml-1 text-xs">({ob.frequency})</span>
                      </SelectItem>
                    ))}
                  </div>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Title *</Label>
            <Input value={form.title} onChange={(e) => update("title", e.target.value)} placeholder="e.g. Q1 VAT Return" required />
          </div>

          <div className="grid gap-4 grid-cols-2">
            <div className="space-y-2">
              <Label>Category</Label>
              <Select value={form.category} onValueChange={(v) => update("category", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Constants.public.Enums.deadline_category.map((c) => (
                    <SelectItem key={c} value={c}>{categoryLabels[c]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Priority</Label>
              <Select value={form.priority} onValueChange={(v) => update("priority", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Constants.public.Enums.deadline_priority.map((p) => (
                    <SelectItem key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Due Date *</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal", !date && "text-muted-foreground")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {date ? format(date, "PPP") : "Pick a date"}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar mode="single" selected={date} onSelect={setDate} initialFocus className={cn("p-3 pointer-events-auto")} />
              </PopoverContent>
            </Popover>
          </div>

          <div className="space-y-2">
            <Label>Client (optional)</Label>
            <Select value={form.client_id} onValueChange={(v) => update("client_id", v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="No client" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No client</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Description</Label>
            <Textarea value={form.description} onChange={(e) => update("description", e.target.value)} placeholder="Additional details…" />
          </div>

          <div className="flex items-center gap-2">
            <Checkbox checked={form.recurring} onCheckedChange={(v) => update("recurring", !!v)} />
            <Label className="cursor-pointer">Recurring deadline</Label>
          </div>

          {form.recurring && (
            <div className="space-y-2">
              <Label>Recurrence</Label>
              <Select value={form.recurrence_interval} onValueChange={(v) => update("recurrence_interval", v)}>
                <SelectTrigger><SelectValue placeholder="Select interval" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="yearly">Yearly</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={createDeadline.isPending}>
              {createDeadline.isPending ? "Creating…" : "Create deadline"}
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeadlineListView({ deadlines, onToggleComplete, onDelete, onVatParsed, onCompose, onVatImport }: {
  deadlines: any[];
  onToggleComplete: (d: any) => void;
  onDelete: (id: string) => void;
  onVatParsed: (suggestion: VatEmailSuggestion) => void;
  onCompose: (deadline: any) => void;
  onVatImport: (deadline: any) => void;
}) {
  const today = startOfDay(new Date());
  const { user } = useAuth();
  const updateDeadline = useUpdateDeadline();
  const { toast } = useToast();
  const [parsingId, setParsingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [intervatDeadline, setIntervatDeadline] = useState<any>(null);

  // Get task counts for all deadlines
  const deadlineIds = deadlines.map((d: any) => d.id);
  const { data: taskCounts = {} } = useTaskCounts(deadlineIds);

  const handleFileUpload = async (deadline: any, file: File) => {
    if (!user) return;
    if (file.type !== "application/pdf") {
      toast({ title: "Only PDF files are allowed", variant: "destructive" });
      return;
    }
    const path = `${user.id}/${deadline.id}/${file.name}`;
    const { error: uploadError } = await supabase.storage
      .from("deadline-documents")
      .upload(path, file, { upsert: true });
    if (uploadError) {
      toast({ title: "Upload failed", description: uploadError.message, variant: "destructive" });
      return;
    }
    try {
      await updateDeadline.mutateAsync({ id: deadline.id, file_path: path });
      toast({ title: "PDF attached, analyzing…" });
    } catch {
      toast({ title: "Failed to save attachment", variant: "destructive" });
      return;
    }

    // Parse the PDF for VAT data via background job
    setParsingId(deadline.id);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const accessToken = sessionData?.session?.access_token;

      const formData = new FormData();
      formData.append("file", file);
      formData.append("clientName", deadline.clients?.company_name || "");
      formData.append("clientEmail", deadline.clients?.email || "");
      formData.append("deadlineTitle", deadline.title || "");
      formData.append("deadlineId", deadline.id);
      formData.append("category", deadline.category || "other");

      const resp = await fetch(
        `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/parse-vat-pdf`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${accessToken || import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}`,
          },
          body: formData,
        }
      );

      if (!resp.ok) {
        const errData = await resp.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to start PDF analysis");
      }

      const { jobId } = await resp.json();

      // Poll for result
      const pollResult = async (): Promise<VatEmailSuggestion> => {
        const { data, error } = await supabase
          .from("pdf_parse_jobs")
          .select("status, result, error")
          .eq("id", jobId)
          .single();

        if (error) throw new Error("Failed to check analysis status");
        if (data.status === "complete" && data.result) {
          return data.result as unknown as VatEmailSuggestion;
        }
        if (data.status === "failed") {
          throw new Error(data.error || "PDF analysis failed");
        }
        await new Promise((r) => setTimeout(r, 2000));
        return pollResult();
      };

      const result = await pollResult();
      onVatParsed({ ...result, sourceDeadline: deadline });
    } catch (err: any) {
      console.error("VAT parse error:", err);
      toast({ title: "Could not analyze PDF", description: err.message, variant: "destructive" });
    } finally {
      setParsingId(null);
    }
  };

  const handleDownload = async (filePath: string) => {
    const { data, error } = await supabase.storage
      .from("deadline-documents")
      .createSignedUrl(filePath, 60);
    if (error || !data?.signedUrl) {
      toast({ title: "Could not generate download link", variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  return (
    <div className="space-y-2">
      {deadlines.length === 0 ? (
        <p className="text-center py-12 text-muted-foreground">No deadlines yet. Create one to get started.</p>
      ) : (
        deadlines.map((d) => {
          const dueDate = parseLocalDate(d.due_date);
          const isOverdue = isBefore(dueDate, today) && !isDone(d.status);
          const StatusIcon = statusIcons[isOverdue ? "overdue" : d.status as DeadlineStatus];

          const tc = (taskCounts as Record<string, { total: number; done: number }>)[d.id];
          const isExpanded = expandedId === d.id;

          return (
            <Collapsible key={d.id} open={isExpanded} onOpenChange={(open) => setExpandedId(open ? d.id : null)}>
              <Card className={cn("border-l-4", STATUS_META[normalizeStatus(d.status)].className)}>
                <CardContent className="flex flex-wrap items-center gap-3 p-4">
                  <button
                    onClick={() => onToggleComplete(d)}
                    className="shrink-0"
                    title={d.status === "completed" ? "Reopen" : "Mark as done"}
                  >
                    <StatusIcon className={cn(
                      "h-5 w-5",
                      d.status === "completed" ? "text-green-600" : isOverdue ? "text-destructive" : "text-muted-foreground"
                    )} />
                  </button>
                  <div className="min-w-0 flex-1 basis-[180px]">
                    <p className="font-medium">{d.title}</p>
                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                      <span className="text-xs text-muted-foreground">{format(dueDate, "dd MMM yyyy")}</span>
                      <Badge variant="outline" className="text-xs">{categoryLabels[d.category as DeadlineCategory]}</Badge>
                                            <span className={cn("text-xs rounded-full px-2 py-0.5", priorityColors[d.priority as DeadlinePriority])}>
                        {d.priority}
                      </span>
                      {d.clients?.company_name && (
                        <span className="text-xs text-muted-foreground">• {d.clients.company_name}</span>
                      )}
                      {(d as any).filing_reference && (
                        <span className="text-xs text-muted-foreground">• Ref: {(d as any).filing_reference}</span>
                      )}
                      {isOverdue && <Badge variant="destructive" className="text-xs">Overdue</Badge>}
                    </div>
                  </div>

                  {/* Task count badge + expand toggle */}
                  <CollapsibleTrigger asChild>
                    <Button variant="ghost" size="sm" className="shrink-0 gap-1.5 text-muted-foreground h-8 px-2">
                      <ListTodo className="h-3.5 w-3.5" />
                      {tc ? (
                        <span className="text-xs">{tc.done}/{tc.total}</span>
                      ) : (
                        <span className="text-xs">0</span>
                      )}
                      {isExpanded ? <ChevronDown className="h-3 w-3" /> : <ChevronRight className="h-3 w-3" />}
                    </Button>
                  </CollapsibleTrigger>

                  {/* PDF attachment */}
                  {d.file_path ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-primary"
                      title="View attached PDF"
                      onClick={() => handleDownload(d.file_path)}
                    >
                      <FileText className="h-4 w-4" />
                    </Button>
                  ) : parsingId === d.id ? (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-primary"
                      title="Analyzing PDF…"
                      disabled
                    >
                      <Loader2 className="h-4 w-4 animate-spin" />
                    </Button>
                  ) : (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground"
                      title={d.category === "vat_return" || d.category === "advance_payment" ? "Importer la déclaration TVA / l'avis VA (PDF/XML)" : "Attach PDF"}
                      onClick={() => {
                        if (d.category === "vat_return" || d.category === "advance_payment") { onVatImport(d); return; }
                        const input = document.createElement("input");
                        input.type = "file";
                        input.accept = "application/pdf";
                        input.onchange = (e) => {
                          const file = (e.target as HTMLInputElement).files?.[0];
                          if (file) handleFileUpload(d, file);
                        };
                        input.click();
                      }}
                    >
                      <Paperclip className="h-4 w-4" />
                    </Button>
                  )}

                  {/* Status stepper */}
                  <DeadlineStatusStepper
                    status={d.status}
                    onChange={(ns) => onToggleComplete({ ...d, _newStatus: ns })}
                    onUnlock={() => { if (confirm("Débloquer cette échéance ? Elle repassera à « Fait ».")) onToggleComplete({ ...d, _newStatus: "completed" }); }}
                  />

                  {/* Intervat export for VAT deadlines */}
                  {d.category === "vat_return" && (d.status === "filed" || d.status === "prepared") && d.clients?.company_name && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground hover:text-primary"
                      title="Export Intervat XML"
                      onClick={() => setIntervatDeadline(d)}
                    >
                      <Download className="h-4 w-4" />
                    </Button>
                  )}

                  {/* Compose email button */}
                  {d.clients?.email && (
                    <Button
                      variant="ghost"
                      size="icon"
                      className="shrink-0 text-muted-foreground"
                      title="Compose email"
                      onClick={() => onCompose(d)}
                    >
                      <Mail className="h-4 w-4" />
                    </Button>
                  )}

                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive shrink-0">
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete deadline?</AlertDialogTitle>
                        <AlertDialogDescription>This will permanently delete "{d.title}".</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={() => onDelete(d.id)}>Delete</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </CardContent>

                {/* Expandable task list */}
                <CollapsibleContent>
                  <div className="border-t">
                    <div className="px-4 pt-3">
                      <DeadlineDocuments
                        deadlineId={d.id}
                        clientId={d.client_id}
                        locked={isLocked(d.status)}
                        onUploaded={() => {
                          const ns = statusAfterDocument(d.status);
                          if (ns && confirm("Passer l'échéance à « Documents reçus » ?")) onToggleComplete({ ...d, _newStatus: ns });
                        }}
                      />
                    </div>
                    <TaskList deadlineId={d.id} clientId={d.client_id || undefined} />
                  </div>
                </CollapsibleContent>
              </Card>
            </Collapsible>
          );
        })
      )}

      {/* Intervat export dialog */}
      <IntervatExportDialog
        open={!!intervatDeadline}
        onOpenChange={(open) => !open && setIntervatDeadline(null)}
        deadline={intervatDeadline}
        clientVatNumber={intervatDeadline?.clients?.company_name ? (intervatDeadline as any).clients?.vat_number : undefined}
        clientName={intervatDeadline?.clients?.company_name}
      />
    </div>
  );
}

function BoardView({ deadlines, onChange }: { deadlines: any[]; onChange: (d: any) => void }) {
  const [dragId, setDragId] = useState<string | null>(null);
  return (
    <div className="grid grid-cols-5 gap-3">
      {WORKFLOW.map((col) => {
        const items = deadlines.filter((d) => normalizeStatus(d.status) === col);
        return (
          <div
            key={col}
            onDragOver={(e) => e.preventDefault()}
            onDrop={() => { const d = deadlines.find((x) => x.id === dragId); if (d && normalizeStatus(d.status) !== col) onChange({ ...d, _newStatus: col }); setDragId(null); }}
            className="rounded-lg bg-muted/50 p-2 min-h-[300px] space-y-2"
          >
            <div className={cn("rounded-md border px-2 py-1 text-xs font-semibold", STATUS_META[col].className)}>
              {STATUS_META[col].label} ({items.length})
            </div>
            {items.map((d) => (
              <div
                key={d.id}
                draggable={!isLocked(d.status)}
                onDragStart={() => setDragId(d.id)}
                className={cn("rounded-md border p-2 text-xs bg-background", !isLocked(d.status) && "cursor-grab")}
              >
                <p className="font-medium truncate">{d.title}</p>
                <p className="text-muted-foreground truncate">{format(parseLocalDate(d.due_date), "dd MMM yyyy")}{d.clients?.company_name ? ` • ${d.clients.company_name}` : ""}</p>
              </div>
            ))}
          </div>
        );
      })}
    </div>
  );
}

function CalendarView({ deadlines, onToggleComplete }: { deadlines: any[]; onToggleComplete: (d: any) => void }) {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const monthStart = startOfMonth(currentMonth);
  const monthEnd = endOfMonth(currentMonth);
  const days = eachDayOfInterval({ start: monthStart, end: monthEnd });
  const startDayOfWeek = getDay(monthStart); // 0 = Sunday
  const today = startOfDay(new Date());

  const getDeadlinesForDay = (day: Date) =>
    deadlines.filter((d) => isSameDay(parseLocalDate(d.due_date), day));

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="outline" size="sm" onClick={() => setCurrentMonth(subMonths(currentMonth, 1))}>← Prev</Button>
        <h3 className="text-lg font-semibold">{format(currentMonth, "MMMM yyyy")}</h3>
        <Button variant="outline" size="sm" onClick={() => setCurrentMonth(addMonths(currentMonth, 1))}>Next →</Button>
      </div>

      <div className="grid grid-cols-7 gap-px bg-border rounded-lg overflow-hidden">
        {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => (
          <div key={day} className="bg-muted p-2 text-center text-xs font-medium text-muted-foreground">{day}</div>
        ))}

        {/* Empty cells for days before month start (adjust for Monday start) */}
        {Array.from({ length: (startDayOfWeek + 6) % 7 }).map((_, i) => (
          <div key={`empty-${i}`} className="bg-background p-2 min-h-[100px]" />
        ))}

        {days.map((day) => {
          const dayDeadlines = getDeadlinesForDay(day);
          return (
            <div
              key={day.toISOString()}
              className={cn(
                "bg-background p-2 min-h-[100px] transition-colors",
                isToday(day) && "bg-primary/5 ring-1 ring-inset ring-primary/20"
              )}
            >
              <p className={cn(
                "text-sm font-medium mb-1",
                isToday(day) && "text-primary"
              )}>
                {format(day, "d")}
              </p>
              <div className="space-y-1">
                {dayDeadlines.map((d) => {
                  const isOverdue = isBefore(parseLocalDate(d.due_date), today) && !isDone(d.status);
                  return (
                    <button
                      key={d.id}
                      onClick={() => onToggleComplete(d)}
                      className={cn(
                        "w-full text-left rounded px-1.5 py-0.5 text-xs truncate transition-colors",
                        "border",
                        STATUS_META[normalizeStatus(d.status)].className,
                        isOverdue && "ring-1 ring-destructive"
                      )}
                      title={`${d.title} (${categoryLabels[d.category as DeadlineCategory]})`}
                    >
                      {d.title}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function Deadlines() {
  const { data: deadlines = [], isLoading } = useDeadlines();
  const updateDeadline = useUpdateDeadline();
  const deleteDeadline = useDeleteDeadline();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("open");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [activeClientsOnly, setActiveClientsOnly] = useState(true);
  const [vatSuggestion, setVatSuggestion] = useState<VatEmailSuggestion | null>(null);
  const [composeDeadline, setComposeDeadline] = useState<any>(null);
  const [vatImport, setVatImport] = useState<{ deadline?: any } | null>(null);

  const filtered = deadlines.filter((d: any) => {
    const ns = normalizeStatus(d.status);
    if (statusFilter === "open" && ns === "filed") return false;
    if (statusFilter !== "all" && statusFilter !== "open" && ns !== statusFilter) return false;
    if (categoryFilter !== "all" && d.category !== categoryFilter) return false;
    if (activeClientsOnly && d.client_id && d.clients?.status && d.clients.status !== "active") return false;
    return true;
  });

  const handleToggleComplete = async (d: any) => {
    const newStatus = d._newStatus || (isDone(d.status) ? "in_progress" : "completed");
    if (!canTransition(d.status, newStatus)) {
      toast({ title: "Échéance verrouillée", description: "Débloquez-la d'abord.", variant: "destructive" });
      return;
    }
    try {
      await updateDeadline.mutateAsync({
        id: d.id,
        status: newStatus,
        completed_at: isDone(newStatus) ? (d.completed_at ?? new Date().toISOString()) : null,
      });
      toast({ title: `Statut : ${STATUS_META[normalizeStatus(newStatus)].label}` });
    } catch {
      toast({ title: "Error updating deadline", variant: "destructive" });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteDeadline.mutateAsync(id);
      toast({ title: "Deadline deleted" });
    } catch {
      toast({ title: "Error deleting deadline", variant: "destructive" });
    }
  };

  const handleCopyEmail = () => {};
  const handleMailto = () => {};

  const pendingCount = deadlines.filter((d: any) => !isDone(d.status)).length;
  const overdueCount = deadlines.filter((d: any) => {
    const dueDate = parseLocalDate(d.due_date);
    return isBefore(dueDate, startOfDay(new Date())) && !isDone(d.status);
  }).length;

  return (
    <FeatureGate requiredPlan="pro">
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Deadlines</h1>
          <p className="text-sm text-muted-foreground">
            {pendingCount} pending{overdueCount > 0 ? `, ${overdueCount} overdue` : ""}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setVatImport({})} className="gap-2">
            <Upload className="h-4 w-4" /> Importer TVA / VA
          </Button>
          <Button onClick={() => setDialogOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" /> Add deadline
          </Button>
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="open">Non envoyées</SelectItem>
            <SelectItem value="all">Tous les statuts</SelectItem>
            {WORKFLOW.map((s) => (
              <SelectItem key={s} value={s}>{STATUS_META[s].label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {Constants.public.Enums.deadline_category.map((c) => (
              <SelectItem key={c} value={c}>{categoryLabels[c]}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="flex items-center gap-2 ml-2">
          <Switch checked={activeClientsOnly} onCheckedChange={setActiveClientsOnly} id="active-only" />
          <Label htmlFor="active-only" className="text-sm cursor-pointer">Active clients only</Label>
        </div>
      </div>

      <Tabs defaultValue="list">
        <TabsList>
          <TabsTrigger value="list" className="gap-2"><List className="h-4 w-4" /> List</TabsTrigger>
          <TabsTrigger value="board" className="gap-2"><ListTodo className="h-4 w-4" /> Tableau</TabsTrigger>
          <TabsTrigger value="calendar" className="gap-2"><CalendarIcon className="h-4 w-4" /> Calendar</TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-4">
          {isLoading ? (
            <div className="flex items-center justify-center py-12">
              <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
            </div>
          ) : (
            <DeadlineListView
              deadlines={filtered}
              onToggleComplete={handleToggleComplete}
              onDelete={handleDelete}
              onVatParsed={setVatSuggestion}
              onCompose={setComposeDeadline}
              onVatImport={(d) => setVatImport({ deadline: d })}
            />
          )}
        </TabsContent>

        <TabsContent value="board" className="mt-4">
          <BoardView deadlines={filtered} onChange={handleToggleComplete} />
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          <CalendarView deadlines={filtered} onToggleComplete={handleToggleComplete} />
        </TabsContent>
      </Tabs>

      <AddDeadlineDialog open={dialogOpen} onOpenChange={setDialogOpen} />

      <VatImportDialog open={!!vatImport} onOpenChange={(o) => !o && setVatImport(null)} deadline={vatImport?.deadline} />

      {/* Email Composer — replaces old VAT email dialog */}
      <EmailComposer
        open={!!vatSuggestion}
        onOpenChange={(open) => !open && setVatSuggestion(null)}
        client={vatSuggestion?.sourceDeadline?.clients}
        deadline={vatSuggestion?.sourceDeadline}
        defaultCategory={vatSuggestion?.sourceDeadline?.category}
        aiSuggestion={vatSuggestion ? {
          subject: vatSuggestion.emailSubject,
          body: vatSuggestion.suggestedEmail,
          clientEmail: vatSuggestion.clientEmail,
        } : null}
      />

      {/* Template-based email composer (from compose button) */}
      <EmailComposer
        open={!!composeDeadline}
        onOpenChange={(open) => !open && setComposeDeadline(null)}
        client={composeDeadline?.clients}
        deadline={composeDeadline}
        defaultCategory={composeDeadline?.category}
      />
    </div>
    </FeatureGate>
  );
}
