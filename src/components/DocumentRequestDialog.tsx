import { useRef, useState } from "react";
import { addDays, format } from "date-fns";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { useDocumentRequestAction } from "@/hooks/useDocumentRequests";
import { asLang, DOCUMENT_LISTS, type Lang } from "../../supabase/functions/_shared/documentRequests";

type ListKey = keyof typeof DOCUMENT_LISTS;
const LANGUAGES: Record<Lang, string> = { fr: "Français", nl: "Nederlands", en: "English" };
interface Props {
  client: { id: string; company_name: string; preferred_language?: string | null };
  deadline?: { id: string; title: string; category: string; due_date: string } | null;
  onClose: () => void;
  /** The request exists, but the client does not know yet: the e-mail comes next. */
  onCreated: (id: string) => void;
}

export default function DocumentRequestDialog({ client, deadline, onClose, onCreated }: Props) {
  const action = useDocumentRequestAction();
  const { toast } = useToast();
  // Clicking twice creates one request.
  const id = useRef(crypto.randomUUID());
  const today = format(new Date(), "yyyy-MM-dd");
  const [list, setList] = useState<ListKey | "none">(deadline && deadline.category in DOCUMENT_LISTS ? deadline.category as ListKey : "none");
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [own, setOwn] = useState<string[]>([]);
  const [line, setLine] = useState("");
  const [language, setLanguage] = useState<Lang>(asLang(client.preferred_language));
  const [due, setDue] = useState(() => {
    const suggestion = format(addDays(new Date(), 10), "yyyy-MM-dd");
    // Some days before the deadline itself, so there is time left to do the work.
    const before = deadline ? format(addDays(new Date(`${deadline.due_date}T12:00:00`), -7), "yyyy-MM-dd") : suggestion;
    return before > today && before < suggestion ? before : suggestion;
  });
  const [reminders, setReminders] = useState(true);

  const standard = list === "none" ? [] : DOCUMENT_LISTS[list].items;
  const extra = line.trim() && !own.includes(line.trim()) ? [...own, line.trim()] : own;
  const labels = [...standard.filter((_, i) => !skipped.has(i)).map((item) => item[language]), ...extra];
  const toggle = (i: number) => setSkipped((s) => { const next = new Set(s); if (!next.delete(i)) next.add(i); return next; });

  const create = () => action.mutate({ action: "create", id: id.current, clientId: client.id, deadlineId: deadline?.id ?? null, dueDate: due, language, reminders, labels }, {
    onSuccess: () => onCreated(id.current),
    onError: (e) => toast({ title: "Demande non créée", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Demander des documents</DialogTitle>
          <DialogDescription>{client.company_name}{deadline ? ` · ${deadline.title}` : ""}</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="request-list">Liste de départ</Label>
              <Select value={list} onValueChange={(v) => { setList(v as ListKey | "none"); setSkipped(new Set()); }}>
                <SelectTrigger id="request-list"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(DOCUMENT_LISTS).map(([key, l]) => <SelectItem key={key} value={key}>{l.name}</SelectItem>)}
                  <SelectItem value="none">Liste vide</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="request-language">Langue du client</Label>
              <Select value={language} onValueChange={(v) => setLanguage(v as Lang)}>
                <SelectTrigger id="request-language"><SelectValue /></SelectTrigger>
                <SelectContent>{Object.entries(LANGUAGES).map(([key, label]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Documents</legend>
            {standard.map((item, i) => (
              <label key={item.fr} className="flex items-start gap-2 text-sm"><Checkbox className="mt-0.5" checked={!skipped.has(i)} onCheckedChange={() => toggle(i)} /> {item[language]}</label>
            ))}
            {own.map((label) => (
              <div key={label} className="flex items-center justify-between gap-2 text-sm">
                <span className="min-w-0 break-words">{label}</span>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7 shrink-0" aria-label={`Retirer : ${label}`} onClick={() => setOwn(own.filter((l) => l !== label))}><X className="h-4 w-4" /></Button>
              </div>
            ))}
            <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); setOwn(extra); setLine(""); }}>
              <Input maxLength={200} aria-label="Autre document" placeholder="Autre document…" value={line} onChange={(e) => setLine(e.target.value)} />
              <Button type="submit" variant="outline" size="icon" aria-label="Ajouter ce document" disabled={!line.trim()}><Plus className="h-4 w-4" /></Button>
            </form>
          </fieldset>
          <div className="space-y-1.5">
            <Label htmlFor="request-due">À recevoir pour le</Label>
            <Input id="request-due" type="date" className="w-44" min={today} value={due} onChange={(e) => setDue(e.target.value)} />
          </div>
          <div className="flex items-start gap-3">
            <Switch id="request-reminders" checked={reminders} onCheckedChange={setReminders} />
            <Label htmlFor="request-reminders" className="font-normal leading-snug">
              Rappeler ce qui manque : 3 jours avant, à la date, puis chaque semaine (4 rappels au maximum)
            </Label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Annuler</Button>
          <Button onClick={create} disabled={!labels.length || labels.length > 30 || !due || due < today || action.isPending}>Continuer vers l'e-mail</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
