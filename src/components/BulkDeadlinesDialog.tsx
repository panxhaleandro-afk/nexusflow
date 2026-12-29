import { useMemo, useState } from "react";
import { format } from "date-fns";
import AssigneeSelect from "@/components/AssigneeSelect";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAuth } from "@/contexts/AuthContext";
import { useClients } from "@/hooks/useClients";
import { useCreateDeadlines, useDeadlines } from "@/hooks/useDeadlines";
import { useToast } from "@/hooks/use-toast";
import { Constants, type Database } from "@/integrations/supabase/types";
import { planBelgian, planSame } from "@/lib/bulkDeadlines";
import { CATEGORY_LABELS, INTERVAL_LABELS, PRIORITY_LABELS } from "@/lib/deadlineStatus";

type Category = Database["public"]["Enums"]["deadline_category"];
type Priority = Database["public"]["Enums"]["deadline_priority"];
const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n > 1 ? many : one}`;

/** The Belgian obligations of a year, or one same deadline, for many clients. Nothing is saved before the button below the preview. */
export default function BulkDeadlinesDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Créer pour plusieurs clients</DialogTitle>
          <DialogDescription>Ce qui existe déjà n'est jamais créé deux fois.</DialogDescription>
        </DialogHeader>
        <BulkForm onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function BulkForm({ onDone }: { onDone: () => void }) {
  const { user } = useAuth();
  const { data: allClients = [] } = useClients();
  const { data: deadlines, error } = useDeadlines();
  const createDeadlines = useCreateDeadlines();
  const { toast } = useToast();
  const today = format(new Date(), "yyyy-MM-dd");
  const thisYear = Number(today.slice(0, 4));

  const [mode, setMode] = useState<"belgian" | "same">("belgian");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [assignee, setAssignee] = useState("");
  const [year, setYear] = useState(thisYear + (today.slice(5, 7) >= "10" ? 1 : 0));
  const [missingVat, setMissingVat] = useState<"" | "monthly" | "quarterly">("");
  const [same, setSame] = useState({ title: "", due_date: "", category: "other" as Category, priority: "medium" as Priority, interval: "once" });

  const clients = useMemo(() => allClients.filter((c) => c.status === "active"), [allClients]);
  const query = search.trim().toLowerCase();
  const visible = clients.filter((c) =>
    (!query || c.company_name.toLowerCase().includes(query)) && (type === "all" || (c.client_type === "physical_person") === (type === "person")));
  const allVisible = visible.length > 0 && visible.every((c) => selected.has(c.id));
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    ids.forEach((id) => on ? next.add(id) : next.delete(id));
    setSelected(next);
  };

  const plan = useMemo(() => {
    const chosen = clients.filter((c) => selected.has(c.id));
    if (!deadlines || !chosen.length) return null;
    if (mode === "belgian") return { past: 0, withoutVat: 0, ...planBelgian({ clients: chosen, existing: deadlines, year, missingVat, today }) };
    if (!same.title.trim() || !same.due_date) return null;
    const recurring = same.interval !== "once";
    return { past: 0, withoutVat: 0, ...planSame({ clients: chosen, existing: deadlines, deadline: {
      title: same.title.trim(), due_date: same.due_date, category: same.category, priority: same.priority,
      recurring, recurrence_interval: recurring ? same.interval : null, recurrence_day: recurring ? Number(same.due_date.slice(8)) : null,
    } }) };
  }, [clients, selected, deadlines, mode, year, missingVat, same, today]);

  const submit = async () => {
    if (!plan?.rows.length) return;
    try {
      await createDeadlines.mutateAsync(plan.rows.map((r) => ({ ...r, assigned_to: assignee || null })));
      toast({ title: `${plural(plan.rows.length, "échéance")} pour ${plural(new Set(plan.rows.map((r) => r.client_id)).size, "client")}` });
      onDone();
    } catch (e) {
      toast({ title: "Création interrompue", description: `${(e as Error).message} Vérifiez l'aperçu et recommencez : ce qui est déjà créé ne le sera pas deux fois.`, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <Tabs value={mode} onValueChange={(v) => setMode(v as typeof mode)}>
        <TabsList><TabsTrigger value="belgian">Obligations belges</TabsTrigger><TabsTrigger value="same">Même échéance</TabsTrigger></TabsList>
        <TabsContent value="belgian" className="grid gap-3 pt-2 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="bulk-year">Année</Label>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger id="bulk-year"><SelectValue /></SelectTrigger>
              <SelectContent>{[thisYear, thisYear + 1].map((y) => <SelectItem key={y} value={String(y)}>{y}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-vat">Clients sans périodicité TVA</Label>
            <Select value={missingVat || "skip"} onValueChange={(v) => setMissingVat(v === "skip" ? "" : v as "monthly" | "quarterly")}>
              <SelectTrigger id="bulk-vat"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="skip">Ne pas créer la TVA</SelectItem>
                <SelectItem value="quarterly">Créer la TVA trimestrielle</SelectItem>
                <SelectItem value="monthly">Créer la TVA mensuelle</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </TabsContent>
        <TabsContent value="same" className="grid gap-3 pt-2 sm:grid-cols-2">
          <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="bulk-title">Titre</Label><Input id="bulk-title" value={same.title} onChange={(e) => setSame({ ...same, title: e.target.value })} /></div>
          <div className="space-y-1.5"><Label htmlFor="bulk-date">Date</Label><Input id="bulk-date" type="date" value={same.due_date} onChange={(e) => setSame({ ...same, due_date: e.target.value })} /></div>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-repeat">Répétition</Label>
            <Select value={same.interval} onValueChange={(interval) => setSame({ ...same, interval })}>
              <SelectTrigger id="bulk-repeat"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="once">Une seule fois</SelectItem>{Object.entries(INTERVAL_LABELS).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-category">Catégorie</Label>
            <Select value={same.category} onValueChange={(v) => setSame({ ...same, category: v as Category })}>
              <SelectTrigger id="bulk-category"><SelectValue /></SelectTrigger>
              <SelectContent>{Constants.public.Enums.deadline_category.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="bulk-priority">Priorité</Label>
            <Select value={same.priority} onValueChange={(v) => setSame({ ...same, priority: v as Priority })}>
              <SelectTrigger id="bulk-priority"><SelectValue /></SelectTrigger>
              <SelectContent>{Constants.public.Enums.deadline_priority.map((p) => <SelectItem key={p} value={p}>{PRIORITY_LABELS[p]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </TabsContent>
      </Tabs>

      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium">Clients actifs ({selected.size} choisis)</legend>
        <div className="flex flex-wrap gap-2">
          <Input className="min-w-40 flex-1" placeholder="Rechercher…" aria-label="Rechercher un client" value={search} onChange={(e) => setSearch(e.target.value)} />
          <Select value={type} onValueChange={setType}>
            <SelectTrigger className="w-44" aria-label="Type de client"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="all">Tous</SelectItem><SelectItem value="business">Entreprises</SelectItem><SelectItem value="person">Particuliers</SelectItem></SelectContent>
          </Select>
        </div>
        <label className="flex items-center gap-2 px-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={allVisible} onChange={(e) => toggle(visible.map((c) => c.id), e.target.checked)} />
          Tout sélectionner ({visible.length})
        </label>
        <ul className="max-h-52 overflow-y-auto rounded-md border">
          {visible.map((c) => (
            <li key={c.id}><label className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm hover:bg-muted">
              <input type="checkbox" className="h-4 w-4 accent-primary" checked={selected.has(c.id)} onChange={(e) => toggle([c.id], e.target.checked)} />
              <span className="truncate">{c.company_name}</span>
              {mode === "belgian" && c.vat_frequency === null && <span className="ml-auto shrink-0 text-xs text-muted-foreground">périodicité TVA inconnue</span>}
            </label></li>
          ))}
          {!visible.length && <li className="p-3 text-center text-sm text-muted-foreground">Aucun client trouvé.</li>}
        </ul>
      </fieldset>

      <div className="flex items-center gap-2 text-sm"><AssigneeSelect className="h-9 w-52 text-sm" value={assignee || user?.id || ""} onChange={setAssignee} /></div>

      <div className="rounded-md border bg-muted/40 p-3 text-sm" aria-live="polite">
        {error ? <p className="text-destructive">Les échéances existantes n'ont pas pu être vérifiées. Fermez cette fenêtre et réessayez.</p>
          : !plan ? <p className="text-muted-foreground">Complétez les champs et choisissez au moins un client pour voir l'aperçu.</p>
          : <>
            <p className="font-medium">{plural(plan.rows.length, "échéance")} à créer</p>
            <ul className="mt-1 space-y-0.5 text-muted-foreground">
              {plan.existing > 0 && <li>Déjà existantes : {plan.existing}</li>}
              {plan.past > 0 && <li>Ignorées, date passée : {plan.past}</li>}
              {plan.withoutVat > 0 && <li>{plural(plan.withoutVat, "client")} sans périodicité TVA : {missingVat ? "le choix ci-dessus est appliqué, sans modifier la fiche du client" : "la TVA n'est pas créée"}</li>}
            </ul>
          </>}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Annuler</Button>
        <Button onClick={submit} disabled={!plan?.rows.length || createDeadlines.isPending}>{createDeadlines.isPending ? "Création…" : `Créer ${plan?.rows.length ?? 0}`}</Button>
      </DialogFooter>
    </div>
  );
}
