import { useState, useEffect, useCallback, useRef, useMemo } from "react";

import {
  useTimeEntries,
  useCreateTimeEntry,
  useUpdateTimeEntry,
  useDeleteTimeEntry,
  useMarkAsInvoiced,
  useToggleInvoiced,
  useSetApprovalStatus,
} from "@/hooks/useTimeEntries";
import { useUserRole } from "@/hooks/useUserRole";
import { canApproveTime } from "@/lib/roles";
import { APPROVAL_LABELS, isInvoiceableTimeEntry, type ApprovalStatus } from "@/lib/timeApproval";
import { useClients } from "@/hooks/useClients";
import { useClientMandates } from "@/hooks/useClients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import {
  format,
  startOfWeek,
  endOfWeek,
  startOfMonth,
  endOfMonth,
  parseISO,
} from "date-fns";
import {
  Plus,
  Play,
  Square,
  CalendarIcon,
  Clock,
  Trash2,
  Pencil,
  Timer,
  CheckCircle2,
  Receipt,
  Search,
  X,
  FileDown,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { Database } from "@/integrations/supabase/types";
import { useUserPreference } from "@/hooks/useUserPreference";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { generateTimesheetPdf } from "@/lib/generateTimesheetPdf";

type MandateType = Database["public"]["Enums"]["mandate_type"];

const mandateTypeLabels: Record<MandateType, string> = {
  vat_returns: "VAT Returns",
  income_tax: "Income Tax",
  corporate_tax: "Corporate Tax",
  annual_accounts: "Annual Accounts",
  payroll: "Payroll",
  bookkeeping: "Bookkeeping",
  advisory: "Advisory",
  other: "Other",
};

function formatDuration(minutes: number) {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${h}h ${m.toString().padStart(2, "0")}m`;
}

function formatTimerDisplay(seconds: number) {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
}

function calcAmount(durationMinutes: number, hourlyRate: number | null) {
  if (!hourlyRate) return null;
  return (durationMinutes / 60) * hourlyRate;
}

// Live timer component
function LiveTimer({
  onStop,
  clientId,
  clients,
}: {
  onStop: (seconds: number, clientId: string, description: string) => void;
  clientId: string;
  clients: any[];
}) {
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(true);
  const [description, setDescription] = useState("");
  const [selectedClient, setSelectedClient] = useState(clientId);
  const intervalRef = useRef<ReturnType<typeof setInterval>>();

  useEffect(() => {
    if (running) {
      intervalRef.current = setInterval(() => setSeconds((s) => s + 1), 1000);
    }
    return () => clearInterval(intervalRef.current);
  }, [running]);

  const handleStop = () => {
    setRunning(false);
    clearInterval(intervalRef.current);
    onStop(seconds, selectedClient, description);
  };

  return (
    <Card className="border-primary/30 bg-primary/5">
      <CardContent className="p-4">
        <div className="flex items-center gap-4">
          <div className="flex-1 flex items-center gap-3">
            <Timer className="h-5 w-5 text-primary animate-pulse" />
            <span className="text-2xl font-mono font-bold tabular-nums">
              {formatTimerDisplay(seconds)}
            </span>
          </div>
          <Input
            placeholder="What are you working on?"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="flex-1"
          />
          <Select value={selectedClient} onValueChange={setSelectedClient}>
            <SelectTrigger className="w-48">
              <SelectValue placeholder="Select client" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No client</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.company_name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button variant="destructive" size="icon" onClick={handleStop}>
            <Square className="h-4 w-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

// Manual entry dialog
function ManualEntryDialog({
  open,
  onOpenChange,
  entry,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry?: any;
}) {
  const createEntry = useCreateTimeEntry();
  const updateEntry = useUpdateTimeEntry();
  const { data: clients = [] } = useClients();
  const { toast } = useToast();
  const isEdit = !!entry;
  const [date, setDate] = useState<Date>(new Date());
  const [selectedClient, setSelectedClient] = useState("");
  const [hours, setHours] = useState("0");
  const [minutes, setMinutes] = useState("30");
  const [description, setDescription] = useState("");
  const [billable, setBillable] = useState(true);
  const [hourlyRate, setHourlyRate] = useState("");

  const { data: mandates = [] } = useClientMandates(selectedClient || undefined);
  const [selectedMandate, setSelectedMandate] = useState("");

  // Initialize / reset state when dialog opens or entry changes
  useEffect(() => {
    if (!open) return;
    if (entry) {
      setDate(parseISO(entry.date));
      setSelectedClient(entry.client_id || "");
      setSelectedMandate(entry.mandate_id || "");
      const total = entry.duration_minutes || 0;
      setHours(String(Math.floor(total / 60)));
      setMinutes(String(total % 60));
      setDescription(entry.description || "");
      setBillable(!!entry.billable);
      setHourlyRate(entry.hourly_rate != null ? String(entry.hourly_rate) : "");
    } else {
      setDate(new Date());
      setSelectedClient("");
      setSelectedMandate("");
      setHours("0");
      setMinutes("30");
      setDescription("");
      setBillable(true);
      setHourlyRate("");
    }
  }, [open, entry]);

  // Reset mandate when client changes manually (not on initial load with entry)
  const initialClientRef = useRef<string | null>(null);
  useEffect(() => {
    if (initialClientRef.current === null) {
      initialClientRef.current = selectedClient;
      return;
    }
    if (initialClientRef.current !== selectedClient) {
      setSelectedMandate("");
      initialClientRef.current = selectedClient;
    }
  }, [selectedClient]);

  const liveAmount = useMemo(() => {
    if (!billable || !hourlyRate) return null;
    const totalMin = (parseInt(hours) || 0) * 60 + (parseInt(minutes) || 0);
    if (totalMin <= 0) return null;
    return (totalMin / 60) * parseFloat(hourlyRate);
  }, [hours, minutes, hourlyRate, billable]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalMinutes = parseInt(hours) * 60 + parseInt(minutes);
    if (totalMinutes <= 0) {
      toast({ title: "Duration must be greater than 0", variant: "destructive" });
      return;
    }
    const payload = {
      date: format(date, "yyyy-MM-dd"),
      duration_minutes: totalMinutes,
      description: description || null,
      client_id: selectedClient || null,
      mandate_id: selectedMandate || null,
      billable,
      hourly_rate: hourlyRate ? parseFloat(hourlyRate) : null,
    };
    try {
      if (isEdit) {
        await updateEntry.mutateAsync({ id: entry.id, ...payload });
        toast({ title: "Saisie mise à jour" });
      } else {
        await createEntry.mutateAsync(payload);
        toast({ title: "Time entry added" });
      }
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const isPending = createEntry.isPending || updateEntry.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier la saisie" : "Log Time"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {format(date, "PPP")}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  selected={date}
                  onSelect={(d) => d && setDate(d)}
                  initialFocus
                  className={cn("p-3 pointer-events-auto")}
                />
              </PopoverContent>
            </Popover>
          </div>

          <div className="grid gap-4 grid-cols-2">
            <div className="space-y-2">
              <Label>Hours</Label>
              <Input type="number" min="0" max="24" value={hours} onChange={(e) => setHours(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Minutes</Label>
              <Input type="number" min="0" max="59" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Client</Label>
            <Select value={selectedClient || "none"} onValueChange={(v) => setSelectedClient(v === "none" ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Select client" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">No client</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedClient && mandates.length > 0 && (
            <div className="space-y-2">
              <Label>Mandate</Label>
              <Select value={selectedMandate || "none"} onValueChange={(v) => setSelectedMandate(v === "none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Select mandate" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No mandate</SelectItem>
                  {mandates.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {mandateTypeLabels[m.mandate_type as MandateType]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label>Description</Label>
            <Input value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What did you work on?" />
          </div>

          <div className="grid gap-4 grid-cols-2">
            <div className="flex items-center gap-2">
              <Checkbox checked={billable} onCheckedChange={(v) => setBillable(!!v)} />
              <Label className="cursor-pointer">Billable</Label>
            </div>
            <div className="space-y-2">
              <Label>Hourly rate (€)</Label>
              <Input type="number" step="0.01" min="0" value={hourlyRate} onChange={(e) => setHourlyRate(e.target.value)} placeholder="0.00" />
            </div>
          </div>

          {liveAmount !== null && (
            <div className="rounded-md border border-primary/20 bg-primary/5 p-3 flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">Amount to invoice</span>
              <span className="text-lg font-bold text-primary">€{liveAmount.toFixed(2)}</span>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Saving…" : isEdit ? "Enregistrer" : "Save entry"}
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

// Per-client invoice recap
function InvoiceRecap({ entries, onMarkInvoiced }: { entries: any[]; onMarkInvoiced: (ids: string[]) => void }) {
  const uninvoiced = entries.filter((e: any) => isInvoiceableTimeEntry(e));

  const byClient = uninvoiced.reduce((acc: Record<string, { name: string; totalMin: number; totalAmount: number; ids: string[] }>, e: any) => {
    const cid = e.client_id;
    if (!acc[cid]) acc[cid] = { name: e.clients?.company_name || "Unknown", totalMin: 0, totalAmount: 0, ids: [] };
    acc[cid].totalMin += e.duration_minutes || 0;
    acc[cid].totalAmount += calcAmount(e.duration_minutes || 0, e.hourly_rate) || 0;
    acc[cid].ids.push(e.id);
    return acc;
  }, {});

  type ClientRecap = { name: string; totalMin: number; totalAmount: number; ids: string[] };
  const clientList = Object.entries(byClient).sort(([, a], [, b]) => (b as ClientRecap).totalAmount - (a as ClientRecap).totalAmount) as [string, ClientRecap][];

  if (clientList.length === 0) return null;

  const grandTotal = clientList.reduce((s, [, c]) => s + c.totalAmount, 0);

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
          <Receipt className="h-4 w-4" /> To Invoice
        </CardTitle>
        <span className="text-sm font-bold">€{grandTotal.toFixed(2)}</span>
      </CardHeader>
      <CardContent className="space-y-2">
        {clientList.map(([cid, c]) => (
          <div key={cid} className="flex items-center justify-between rounded-md border p-3">
            <div className="space-y-0.5">
              <p className="text-sm font-medium">{c.name}</p>
              <p className="text-xs text-muted-foreground">
                {formatDuration(c.totalMin)} · {c.ids.length} {c.ids.length === 1 ? "entry" : "entries"}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <span className="text-sm font-bold">€{c.totalAmount.toFixed(2)}</span>
              <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onMarkInvoiced(c.ids)}>
                <CheckCircle2 className="h-3.5 w-3.5" /> Mark invoiced
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

export default function TimeTracking() {
  const { toast } = useToast();
  const { data: clients = [] } = useClients();
  const { data: companyProfile } = useCompanyProfile();
  const createEntry = useCreateTimeEntry();
  const deleteEntry = useDeleteTimeEntry();
  const markInvoiced = useMarkAsInvoiced();
  const toggleInvoiced = useToggleInvoiced();
  const setApproval = useSetApprovalStatus();
  const { data: myRole } = useUserRole();
  const mayApprove = canApproveTime(myRole);
  const changeApproval = async (ids: string[], status: ApprovalStatus) => {
    try {
      await setApproval.mutateAsync({ ids, status });
      toast({ title: `${ids.length} saisie(s) : ${APPROVAL_LABELS[status]}` });
    } catch (e: any) {
      toast({ title: "Action impossible", description: e.message, variant: "destructive" });
    }
  };
  const [exportingPdf, setExportingPdf] = useState(false);

  const [timerActive, setTimerActive] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<any | null>(null);
  const [viewRange, setViewRange] = useUserPreference<"week" | "month" | "all" | "custom">("tt:viewRange", "all");
  const [customFrom, setCustomFrom] = useState<Date | undefined>(startOfMonth(new Date()));
  const [customTo, setCustomTo] = useState<Date | undefined>(endOfMonth(new Date()));

  // Filters (account-level persisted)
  const [searchText, setSearchText] = useState("");
  const [filterClientId, setFilterClientId] = useUserPreference<string>("tt:filterClientId", "all");
  const [filterMandateType, setFilterMandateType] = useUserPreference<string>("tt:filterMandateType", "all");
  const [filterStatus, setFilterStatus] = useUserPreference<string>("tt:filterStatus", "uninvoiced");

  const now = new Date();
  const dateRange =
    viewRange === "week"
      ? {
          from: format(startOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd"),
          to: format(endOfWeek(now, { weekStartsOn: 1 }), "yyyy-MM-dd"),
        }
      : viewRange === "month"
      ? {
          from: format(startOfMonth(now), "yyyy-MM-dd"),
          to: format(endOfMonth(now), "yyyy-MM-dd"),
        }
      : viewRange === "all"
      ? { from: "1970-01-01", to: format(new Date(now.getFullYear() + 5, 11, 31), "yyyy-MM-dd") }
      : {
          from: format(customFrom ?? startOfMonth(now), "yyyy-MM-dd"),
          to: format(customTo ?? endOfMonth(now), "yyyy-MM-dd"),
        };

  const { data: allEntries = [], isLoading } = useTimeEntries(dateRange);

  const entries = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    return allEntries.filter((e: any) => {
      if (filterClientId !== "all") {
        if (filterClientId === "none" ? !!e.client_id : e.client_id !== filterClientId) return false;
      }
      if (filterMandateType !== "all") {
        const mt = e.client_mandates?.mandate_type;
        if (filterMandateType === "none" ? !!mt : mt !== filterMandateType) return false;
      }
      if (filterStatus !== "all") {
        if (filterStatus === "billable" && !e.billable) return false;
        if (filterStatus === "non_billable" && e.billable) return false;
        if (filterStatus === "invoiced" && !e.invoiced) return false;
        if (filterStatus === "uninvoiced" && (e.invoiced || !e.billable)) return false;
      }
      if (q) {
        const hay = `${e.description || ""} ${e.clients?.company_name || ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEntries, searchText, filterClientId, filterMandateType, filterStatus]);

  const hasActiveFilters =
    searchText !== "" ||
    filterClientId !== "all" ||
    filterMandateType !== "all" ||
    filterStatus !== "all";

  const resetFilters = () => {
    setSearchText("");
    setFilterClientId("all");
    setFilterMandateType("all");
    setFilterStatus("all");
  };


  const totalMinutes = entries.reduce((sum: number, e: any) => sum + (e.duration_minutes || 0), 0);
  const billableMinutes = entries.filter((e: any) => e.billable).reduce((sum: number, e: any) => sum + (e.duration_minutes || 0), 0);
  const totalRevenue = entries
    .filter((e: any) => e.billable && e.hourly_rate)
    .reduce((sum: number, e: any) => sum + ((e.duration_minutes || 0) / 60) * (e.hourly_rate || 0), 0);

  const handleTimerStop = async (seconds: number, clientId: string, description: string) => {
    setTimerActive(false);
    const durationMinutes = Math.max(1, Math.round(seconds / 60));
    try {
      await createEntry.mutateAsync({
        date: format(new Date(), "yyyy-MM-dd"),
        duration_minutes: durationMinutes,
        description: description || null,
        client_id: clientId && clientId !== "none" ? clientId : null,
        billable: true,
      });
      toast({ title: `Logged ${formatDuration(durationMinutes)}` });
    } catch {
      toast({ title: "Error saving time entry", variant: "destructive" });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteEntry.mutateAsync(id);
      toast({ title: "Entry deleted" });
    } catch {
      toast({ title: "Error deleting entry", variant: "destructive" });
    }
  };

  const handleMarkInvoiced = async (ids: string[]) => {
    try {
      await markInvoiced.mutateAsync(ids);
      toast({ title: `${ids.length} entries marked as invoiced` });
    } catch {
      toast({ title: "Error marking entries", variant: "destructive" });
    }
  };

  const handleExportPdf = async () => {
    if (entries.length === 0) return;
    setExportingPdf(true);
    try {
      let logoBase64: string | null = null;
      if (companyProfile?.logo_url) {
        try {
          const resp = await fetch(companyProfile.logo_url);
          const blob = await resp.blob();
          logoBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
        } catch { /* skip */ }
      }

      const periodLabel =
        viewRange === "week"
          ? `Semaine du ${format(startOfWeek(now, { weekStartsOn: 1 }), "dd/MM/yyyy")} au ${format(endOfWeek(now, { weekStartsOn: 1 }), "dd/MM/yyyy")}`
          : viewRange === "month"
          ? format(now, "MMMM yyyy")
          : viewRange === "custom"
          ? `${customFrom ? format(customFrom, "dd/MM/yyyy") : "—"} → ${customTo ? format(customTo, "dd/MM/yyyy") : "—"}`
          : "Tout l'historique";

      const clientFilterName =
        filterClientId !== "all" && filterClientId !== "none"
          ? clients.find((c) => c.id === filterClientId)?.company_name ?? null
          : null;

      const filterBits: string[] = [];
      if (filterMandateType !== "all") {
        filterBits.push(
          `Mandat : ${filterMandateType === "none" ? "Sans mandat" : mandateTypeLabels[filterMandateType as MandateType]}`
        );
      }
      if (filterStatus !== "all") {
        const statusMap: Record<string, string> = {
          billable: "Facturable",
          non_billable: "Non facturable",
          uninvoiced: "À facturer",
          invoiced: "Facturé",
        };
        filterBits.push(`Statut : ${statusMap[filterStatus] ?? filterStatus}`);
      }
      if (searchText.trim()) filterBits.push(`Recherche : "${searchText.trim()}"`);

      await generateTimesheetPdf(
        entries as any,
        { ...(companyProfile ?? {}), logoBase64 } as any,
        {
          periodLabel,
          billingClients: clients,
          clientFilterName,
          filtersLabel: filterBits.length ? filterBits.join(" · ") : null,
        }
      );
      toast({ title: "PDF généré" });
    } catch (err: any) {
      toast({ title: "Erreur export PDF", description: err.message, variant: "destructive" });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleToggleInvoiced = async (id: string, currentValue: boolean) => {
    try {
      await toggleInvoiced.mutateAsync({ id, invoiced: !currentValue });
      toast({ title: !currentValue ? "Marked as invoiced" : "Marked as not invoiced" });
    } catch {
      toast({ title: "Error updating entry", variant: "destructive" });
    }
  };

  // Group entries by date
  const grouped = entries.reduce((acc: Record<string, any[]>, entry: any) => {
    const date = entry.date;
    if (!acc[date]) acc[date] = [];
    acc[date].push(entry);
    return acc;
  }, {});

  return (
    <>
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Time Tracking</h1>
          <p className="text-sm text-muted-foreground">Track time spent on client work</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={handleExportPdf}
            disabled={entries.length === 0 || exportingPdf}
            className="gap-2"
            title={entries.length === 0 ? "Aucune prestation à exporter" : "Exporter en PDF"}
          >
            <FileDown className="h-4 w-4" /> {exportingPdf ? "Export…" : "Exporter PDF"}
          </Button>
          {!timerActive && (
            <Button variant="outline" onClick={() => setTimerActive(true)} className="gap-2">
              <Play className="h-4 w-4" /> Start timer
            </Button>
          )}
          <Button onClick={() => setDialogOpen(true)} className="gap-2">
            <Plus className="h-4 w-4" /> Log time
          </Button>
        </div>
      </div>

      {timerActive && <LiveTimer onStop={handleTimerStop} clientId="" clients={clients} />}

      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Time</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{formatDuration(totalMinutes)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Billable Time</CardTitle>
            <Clock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{formatDuration(billableMinutes)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Revenue</CardTitle>
            <span className="text-sm text-muted-foreground">€</span>
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">€{totalRevenue.toFixed(2)}</p>
          </CardContent>
        </Card>
      </div>

      {(() => {
        const open = (entries as any[]).filter((e) => !e.invoiced);
        const drafts = open.filter((e) => e.approval_status === "draft").map((e) => e.id);
        const submitted = open.filter((e) => e.approval_status === "submitted").map((e) => e.id);
        if (!drafts.length && !submitted.length) return null;
        return (
          <Card>
            <CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <span className="font-medium">Validation des heures</span>
              <span className="text-muted-foreground">{drafts.length} brouillon(s), {submitted.length} soumise(s) — seules les heures validées sont facturables.</span>
              <div className="ml-auto flex gap-2">
                {drafts.length > 0 && <Button size="sm" variant="outline" onClick={() => changeApproval(drafts, "submitted")}>Soumettre les brouillons</Button>}
                {submitted.length > 0 && mayApprove && <Button size="sm" onClick={() => changeApproval(submitted, "approved")}>Valider les heures soumises</Button>}
              </div>
            </CardContent>
          </Card>
        );
      })()}
      <InvoiceRecap entries={entries} onMarkInvoiced={handleMarkInvoiced} />

      <Card>
        <CardContent className="p-4 space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Rechercher description ou client…"
                value={searchText}
                onChange={(e) => setSearchText(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select value={viewRange} onValueChange={(v) => setViewRange(v as any)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tout l'historique</SelectItem>
                <SelectItem value="week">Cette semaine</SelectItem>
                <SelectItem value="month">Ce mois</SelectItem>
                <SelectItem value="custom">Plage personnalisée</SelectItem>
              </SelectContent>
            </Select>
            {viewRange === "custom" && (
              <>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="justify-start text-left font-normal">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {customFrom ? format(customFrom, "dd/MM/yyyy") : "Du"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={customFrom} onSelect={setCustomFrom} initialFocus className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" className="justify-start text-left font-normal">
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {customTo ? format(customTo, "dd/MM/yyyy") : "Au"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar mode="single" selected={customTo} onSelect={setCustomTo} initialFocus className={cn("p-3 pointer-events-auto")} />
                  </PopoverContent>
                </Popover>
              </>
            )}
            <Select value={filterClientId} onValueChange={setFilterClientId}>
              <SelectTrigger className="w-48">
                <SelectValue placeholder="Client" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les clients</SelectItem>
                <SelectItem value="none">Sans client</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterMandateType} onValueChange={setFilterMandateType}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Mandat" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les mandats</SelectItem>
                <SelectItem value="none">Sans mandat</SelectItem>
                {(Object.keys(mandateTypeLabels) as MandateType[]).map((mt) => (
                  <SelectItem key={mt} value={mt}>{mandateTypeLabels[mt]}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Statut" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tous les statuts</SelectItem>
                <SelectItem value="billable">Facturable</SelectItem>
                <SelectItem value="non_billable">Non facturable</SelectItem>
                <SelectItem value="uninvoiced">À facturer</SelectItem>
                <SelectItem value="invoiced">Facturé</SelectItem>
              </SelectContent>
            </Select>
            {hasActiveFilters && (
              <Button variant="ghost" size="sm" onClick={resetFilters} className="gap-1">
                <X className="h-4 w-4" /> Réinitialiser
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground">
            {entries.length} saisie{entries.length === 1 ? "" : "s"}
            {hasActiveFilters && allEntries.length !== entries.length && ` sur ${allEntries.length}`}
          </p>
        </CardContent>
      </Card>


      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : Object.keys(grouped).length === 0 ? (
        <p className="text-center py-12 text-muted-foreground">
          No time entries yet. Start the timer or log time manually.
        </p>
      ) : (
        <div className="space-y-6">
          {Object.entries(grouped)
            .sort(([a], [b]) => b.localeCompare(a))
            .map(([date, dayEntries]) => {
              const dayTotal = (dayEntries as any[]).reduce((sum, e) => sum + (e.duration_minutes || 0), 0);
              return (
                <div key={date}>
                  <div className="flex items-center justify-between mb-2">
                    <h3 className="text-sm font-medium">{format(parseISO(date), "EEEE, dd MMM yyyy")}</h3>
                    <span className="text-sm text-muted-foreground">{formatDuration(dayTotal)}</span>
                  </div>
                  <div className="rounded-lg border bg-card">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Description</TableHead>
                          <TableHead>Client</TableHead>
                          <TableHead>Mandate</TableHead>
                          <TableHead className="text-right">Duration</TableHead>
                          <TableHead className="text-right">Amount</TableHead>
                          <TableHead className="text-right">Status</TableHead>
                          <TableHead className="w-24" />
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(dayEntries as any[]).map((entry) => {
                          const amount = calcAmount(entry.duration_minutes, entry.hourly_rate);
                          const isInvoiced = !!(entry as any).invoiced;
                          return (
                            <TableRow key={entry.id} className={cn(isInvoiced && "opacity-60")}>
                              <TableCell>
                                {entry.description || (
                                  <span className="text-muted-foreground italic">No description</span>
                                )}
                              </TableCell>
                              <TableCell>{entry.clients?.company_name || "—"}</TableCell>
                              <TableCell>
                                {entry.client_mandates
                                  ? mandateTypeLabels[entry.client_mandates.mandate_type as MandateType]
                                  : "—"}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {formatDuration(entry.duration_minutes)}
                              </TableCell>
                              <TableCell className="text-right font-mono">
                                {amount !== null ? `€${amount.toFixed(2)}` : "—"}
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-1 flex-wrap">
                                {(() => {
                                  const st = (entry.approval_status || "approved") as ApprovalStatus;
                                  if (isInvoiced) return null;
                                  return (
                                    <>
                                      <Badge variant={st === "approved" ? "secondary" : "outline"} className="text-xs">{APPROVAL_LABELS[st]}</Badge>
                                      {st === "draft" && (
                                        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => changeApproval([entry.id], "submitted")}>Soumettre</Button>
                                      )}
                                      {st !== "approved" && mayApprove && (
                                        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => changeApproval([entry.id], "approved")}>Valider</Button>
                                      )}
                                      {st !== "draft" && mayApprove && (
                                        <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => changeApproval([entry.id], "draft")}>Renvoyer</Button>
                                      )}
                                    </>
                                  );
                                })()}
                                {entry.billable ? (
                                  <Badge
                                    variant={isInvoiced ? "secondary" : "default"}
                                    className="text-xs cursor-pointer"
                                    onClick={() => handleToggleInvoiced(entry.id, isInvoiced)}
                                  >
                                    {isInvoiced ? (
                                      <><CheckCircle2 className="h-3 w-3 mr-1" /> Invoiced</>
                                    ) : (
                                      "Billable"
                                    )}
                                  </Badge>
                                ) : (
                                  <Badge variant="outline" className="text-xs">Non-billable</Badge>
                                )}
                                </div>
                              </TableCell>
                              <TableCell>
                                <div className="flex items-center justify-end gap-1">
                                  {isInvoiced ? (
                                    <AlertDialog>
                                      <AlertDialogTrigger asChild>
                                        <Button variant="ghost" size="icon" title="Annuler la facturation puis modifier">
                                          <Pencil className="h-4 w-4" />
                                        </Button>
                                      </AlertDialogTrigger>
                                      <AlertDialogContent>
                                        <AlertDialogHeader>
                                          <AlertDialogTitle>Annuler la facturation puis modifier ?</AlertDialogTitle>
                                          <AlertDialogDescription>
                                            Cette saisie est marquée comme facturée. Pour la modifier, son statut sera repassé à « à facturer ». Si elle est liée à une facture en brouillon, la ligne sera ensuite mise à jour automatiquement.
                                          </AlertDialogDescription>
                                        </AlertDialogHeader>
                                        <AlertDialogFooter>
                                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                                          <AlertDialogAction
                                            onClick={async () => {
                                              try {
                                                await toggleInvoiced.mutateAsync({ id: entry.id, invoiced: false });
                                                setEditingEntry({ ...entry, invoiced: false, invoiced_at: null });
                                              } catch {
                                                toast({ title: "Erreur lors de l'annulation", variant: "destructive" });
                                              }
                                            }}
                                          >
                                            Annuler la facturation et modifier
                                          </AlertDialogAction>
                                        </AlertDialogFooter>
                                      </AlertDialogContent>
                                    </AlertDialog>
                                  ) : (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => setEditingEntry(entry)}
                                      title="Modifier"
                                    >
                                      <Pencil className="h-4 w-4" />
                                    </Button>
                                  )}
                                  <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                      <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </AlertDialogTrigger>
                                    <AlertDialogContent>
                                      <AlertDialogHeader>
                                        <AlertDialogTitle>Delete time entry?</AlertDialogTitle>
                                        <AlertDialogDescription>
                                          This will permanently delete this time entry.
                                        </AlertDialogDescription>
                                      </AlertDialogHeader>
                                      <AlertDialogFooter>
                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                        <AlertDialogAction onClick={() => handleDelete(entry.id)}>Delete</AlertDialogAction>
                                      </AlertDialogFooter>
                                    </AlertDialogContent>
                                  </AlertDialog>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              );
            })}
        </div>
      )}

      <ManualEntryDialog open={dialogOpen} onOpenChange={setDialogOpen} />
      <ManualEntryDialog
        open={!!editingEntry}
        onOpenChange={(o) => { if (!o) setEditingEntry(null); }}
        entry={editingEntry ?? undefined}
      />
    </div>
    </>
  );
}
