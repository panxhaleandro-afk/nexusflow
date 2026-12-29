import { useEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { fr } from "date-fns/locale";
import { CalendarIcon } from "lucide-react";
import ClientPicker from "@/components/ClientPicker";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useClientMandates, useClients } from "@/hooks/useClients";
import { useCreateTimeEntry, useSuggestedHourlyRate, useUpdateTimeEntry } from "@/hooks/useTimeEntries";
import { useToast } from "@/hooks/use-toast";
import { MANDATE_LABELS } from "@/lib/deadlineStatus";
import { cn } from "@/lib/utils";

/** Adds or edits time. `defaults` fills in the day and client of a new entry. */
export default function TimeEntryDialog({
  open,
  onOpenChange,
  entry,
  defaults,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry?: any;
  defaults?: { date: string; clientId: string } | null;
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
  const [hourlyRate, setHourlyRate] = useState<string | null>(null);

  const { data: suggestedRate } = useSuggestedHourlyRate(selectedClient);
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
      setDate(defaults ? parseISO(defaults.date) : new Date());
      setSelectedClient(defaults?.clientId ?? "");
      setSelectedMandate("");
      setHours("0");
      setMinutes("30");
      setDescription("");
      setBillable(true);
      setHourlyRate(null);
    }
  }, [open, entry, defaults]);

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

  // New time starts from the last rate used for this client, as the timer does. The user can empty the field.
  const rate = hourlyRate ?? (isEdit || suggestedRate == null ? "" : String(suggestedRate));

  const liveAmount = useMemo(() => {
    if (!billable || !rate) return null;
    const totalMin = (parseInt(hours) || 0) * 60 + (parseInt(minutes) || 0);
    if (totalMin <= 0) return null;
    return (totalMin / 60) * parseFloat(rate);
  }, [hours, minutes, rate, billable]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalMinutes = (parseInt(hours) || 0) * 60 + (parseInt(minutes) || 0);
    if (totalMinutes <= 0) {
      toast({ title: "La durée doit être supérieure à 0", variant: "destructive" });
      return;
    }
    const payload = {
      date: format(date, "yyyy-MM-dd"),
      duration_minutes: totalMinutes,
      description: description || null,
      client_id: selectedClient || null,
      mandate_id: selectedMandate || null,
      billable,
      hourly_rate: rate ? parseFloat(rate) : null,
    };
    try {
      if (isEdit) {
        await updateEntry.mutateAsync({ id: entry.id, ...payload });
        toast({ title: "Saisie mise à jour" });
      } else {
        await createEntry.mutateAsync(payload);
        toast({ title: "Temps enregistré" });
      }
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const isPending = createEntry.isPending || updateEntry.isPending;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Modifier la saisie" : "Ajouter du temps"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Date</Label>
            <Popover>
              <PopoverTrigger asChild>
                <Button variant="outline" className={cn("w-full justify-start text-left font-normal")}>
                  <CalendarIcon className="mr-2 h-4 w-4" />
                  {format(date, "PPP", { locale: fr })}
                </Button>
              </PopoverTrigger>
              <PopoverContent className="w-auto p-0" align="start">
                <Calendar
                  mode="single"
                  locale={fr}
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
              <Label htmlFor="entry-hours">Heures</Label>
              <Input id="entry-hours" type="number" min="0" max="24" value={hours} onChange={(e) => setHours(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="entry-minutes">Minutes</Label>
              <Input id="entry-minutes" type="number" min="0" max="59" value={minutes} onChange={(e) => setMinutes(e.target.value)} />
            </div>
          </div>

          <div className="space-y-2">
            <Label>Client</Label>
            <ClientPicker value={selectedClient} onChange={setSelectedClient} clients={clients} />
          </div>

          {selectedClient && mandates.length > 0 && (
            <div className="space-y-2">
              <Label>Mandat</Label>
              <Select value={selectedMandate || "none"} onValueChange={(v) => setSelectedMandate(v === "none" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Choisir un mandat" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sans mandat</SelectItem>
                  {mandates.map((m) => (
                    <SelectItem key={m.id} value={m.id}>
                      {MANDATE_LABELS[m.mandate_type]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="entry-description">Description</Label>
            <Input id="entry-description" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Travail effectué" />
          </div>

          <div className="grid gap-4 grid-cols-2">
            <div className="flex items-center gap-2">
              <Checkbox id="entry-billable" checked={billable} onCheckedChange={(v) => setBillable(!!v)} />
              <Label htmlFor="entry-billable" className="cursor-pointer">Facturable</Label>
            </div>
            <div className="space-y-2">
              <Label htmlFor="entry-rate">Taux horaire (€)</Label>
              <Input id="entry-rate" type="number" step="0.01" min="0" value={rate} onChange={(e) => setHourlyRate(e.target.value)} placeholder="0.00" />
            </div>
          </div>

          {liveAmount !== null && (
            <div className="rounded-md border border-primary/20 bg-primary/5 p-3 flex items-center justify-between">
              <span className="text-sm font-medium text-muted-foreground">Montant à facturer</span>
              <span className="text-lg font-bold text-primary">€{liveAmount.toFixed(2)}</span>
            </div>
          )}

          <div className="flex gap-2 pt-2">
            <Button type="submit" disabled={isPending}>
              {isPending ? "Enregistrement…" : "Enregistrer"}
            </Button>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
