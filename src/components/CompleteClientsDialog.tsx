import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useCompleteClients, type Client } from "@/hooks/useClients";
import { useToast } from "@/hooks/use-toast";
import { COMPLETION_GROUPS, completionGroup, needsCompletion, planCompletion, type CompletionGroup } from "@/lib/clientCompletion";

const VAT_LABELS: Record<string, string> = { monthly: "TVA mensuelle", quarterly: "TVA trimestrielle", none: "pas de TVA" };
const files = (n: number) => `${n} fiche${n > 1 ? "s" : ""}`;

/** Client type and VAT frequency for many files at once. Nothing is saved before the button below the preview. */
export default function CompleteClientsDialog({ open, onOpenChange, clients }: { open: boolean; onOpenChange: (open: boolean) => void; clients: Client[] }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Compléter les fiches</DialogTitle>
          <DialogDescription>Le type et la périodicité TVA décident des échéances créées pour chaque client. Une périodicité déjà remplie n'est jamais remplacée.</DialogDescription>
        </DialogHeader>
        <CompletionForm clients={clients} onDone={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function CompletionForm({ clients, onDone }: { clients: Client[]; onDone: () => void }) {
  const completeClients = useCompleteClients();
  const { toast } = useToast();
  const [group, setGroup] = useState<CompletionGroup | "all">("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [clientType, setClientType] = useState("");
  const [vatFrequency, setVatFrequency] = useState("");

  const todo = useMemo(() => clients.filter(needsCompletion).map((c) => ({ ...c, group: completionGroup(c) })), [clients]);
  const query = search.trim().toLowerCase();
  const visible = todo.filter((c) => (group === "all" || c.group === group) && (!query || c.company_name.toLowerCase().includes(query)));
  const allVisible = visible.length > 0 && visible.every((c) => selected.has(c.id));
  const toggle = (ids: string[], on: boolean) => {
    const next = new Set(selected);
    ids.forEach((id) => on ? next.add(id) : next.delete(id));
    setSelected(next);
  };
  const chosen = todo.filter((c) => selected.has(c.id));
  const plan = planCompletion(chosen, { clientType, vatFrequency });

  const submit = async () => {
    try {
      const saved = await completeClients.mutateAsync({ ...plan, clientType, vatFrequency });
      const refused = plan.changed - saved;
      toast({ title: `${files(saved)} complétée${saved > 1 ? "s" : ""}`, description: refused ? `${files(refused)} non modifiée${refused > 1 ? "s" : ""} : déjà remplie entre-temps, ou gérée par un collègue.` : undefined });
      // The dialog stays open for the next group.
      setSelected(new Set());
      setClientType("");
      setVatFrequency("");
    } catch (e) {
      toast({ title: "Enregistrement interrompu", description: `${(e as Error).message} Vérifiez l'aperçu et recommencez.`, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="complete-group">Fiches à compléter</Label>
          {/* Clients that leave the list must not stay selected. */}
          <Select value={group} onValueChange={(v) => { setGroup(v as typeof group); setSelected(new Set()); }}>
            <SelectTrigger id="complete-group"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Toutes ({todo.length})</SelectItem>
              {Object.entries(COMPLETION_GROUPS).map(([key, label]) => <SelectItem key={key} value={key}>{label} ({todo.filter((c) => c.group === key).length})</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="complete-search">Rechercher</Label>
          <Input id="complete-search" placeholder="Nom du client…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <fieldset className="space-y-2">
        <legend className="mb-1.5 text-sm font-medium">{`Clients (${selected.size} choisi${selected.size > 1 ? "s" : ""})`}</legend>
        <label className="flex items-center gap-2 px-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 accent-primary" checked={allVisible} onChange={(e) => toggle(visible.map((c) => c.id), e.target.checked)} />
          Tout sélectionner ({visible.length})
        </label>
        <ul className="max-h-60 overflow-y-auto rounded-md border">
          {visible.map((c) => (
            <li key={c.id}><label className="flex cursor-pointer items-center gap-2 px-2 py-1.5 text-sm hover:bg-muted">
              <input type="checkbox" className="h-4 w-4 shrink-0 accent-primary" checked={selected.has(c.id)} onChange={(e) => toggle([c.id], e.target.checked)} />
              <span className="truncate">{c.company_name}</span>
              <span className="ml-auto shrink-0 text-right text-xs text-muted-foreground">
                {[c.legal_form, c.vat_number, c.client_type === "physical_person" ? "personne physique" : "entreprise", VAT_LABELS[c.vat_frequency ?? ""]].filter(Boolean).join(" · ")}
              </span>
            </label></li>
          ))}
          {!visible.length && <li className="p-3 text-center text-sm text-muted-foreground">Aucune fiche à compléter ici.</li>}
        </ul>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="complete-type">Type de client</Label>
          <Select value={clientType || "keep"} onValueChange={(v) => setClientType(v === "keep" ? "" : v)}>
            <SelectTrigger id="complete-type"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="keep">Ne pas changer le type</SelectItem>
              <SelectItem value="business">Entreprise</SelectItem>
              <SelectItem value="physical_person">Personne physique</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="complete-vat">Périodicité TVA</Label>
          <Select value={vatFrequency || "keep"} onValueChange={(v) => setVatFrequency(v === "keep" ? "" : v)}>
            <SelectTrigger id="complete-vat"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="keep">Ne pas remplir la TVA</SelectItem>
              <SelectItem value="quarterly">Trimestrielle</SelectItem>
              <SelectItem value="monthly">Mensuelle</SelectItem>
              <SelectItem value="none">Pas de déclaration TVA</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-md border bg-muted/40 p-3 text-sm" aria-live="polite">
        {!chosen.length || (!clientType && !vatFrequency) ? <p className="text-muted-foreground">Choisissez des clients, puis un type ou une périodicité, pour voir l'aperçu.</p> : <>
          <p className="font-medium">{`${files(plan.changed)} ${plan.changed > 1 ? "vont" : "va"} changer`}</p>
          <ul className="mt-1 space-y-0.5 text-muted-foreground">
            {plan.typeIds.length > 0 && <li>Type : {plan.typeIds.length}</li>}
            {plan.vatIds.length > 0 && <li>Périodicité TVA : {plan.vatIds.length}</li>}
            {plan.kept > 0 && <li>Périodicité déjà remplie, conservée : {plan.kept}</li>}
            {plan.typeIds.length > 0 && <li>Les échéances déjà créées ne sont pas modifiées.</li>}
          </ul>
        </>}
      </div>

      <DialogFooter>
        <Button variant="outline" onClick={onDone}>Fermer</Button>
        <Button onClick={submit} disabled={!plan.changed || completeClients.isPending}>{completeClients.isPending ? "Enregistrement…" : `Enregistrer ${files(plan.changed)}`}</Button>
      </DialogFooter>
    </div>
  );
}
