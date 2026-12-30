import { useState } from "react";
import { format, parseISO } from "date-fns";
import { Check, Copy, FileText, Mail, MoreHorizontal, RotateCcw, Upload } from "lucide-react";
import DocumentRequestDialog from "@/components/DocumentRequestDialog";
import EmailComposer, { type PreparedMail } from "@/components/EmailComposer";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { useAuth } from "@/contexts/AuthContext";
import { useCanSendEmail, useConfirmEmail } from "@/hooks/useClientEmail";
import { useDocumentRequestAction, useDocumentRequests, type DocumentRequest } from "@/hooks/useDocumentRequests";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { ITEM_STATUS, requestTodo, TODO_LABELS, type ItemStatus } from "@/lib/requestState";
import { asLang, MAX_REMINDERS, reminderMail, requestMail } from "../../supabase/functions/_shared/documentRequests";

interface Props {
  client: { id: string; company_name: string; email?: string | null; preferred_language?: string | null };
  deadline?: { id: string; title: string; category: string; due_date: string } | null;
}
const day = (d: string) => format(parseISO(d), "dd/MM/yyyy");

/** Asking a client for documents and checking what comes in, for a whole client or one deadline. */
export default function DocumentRequests({ client, deadline }: Props) {
  const { data: requests = [], error, refetch } = useDocumentRequests(deadline ? { deadlineId: deadline.id } : { clientId: client.id });
  const action = useDocumentRequestAction();
  const { toast } = useToast();
  const [asking, setAsking] = useState(false);
  const [mail, setMail] = useState<PreparedMail | null>(null);
  const fail = (e: Error) => toast({ title: "Action impossible", description: e.message, variant: "destructive" });

  /** The text is made from what is missing now, so it is read again first. */
  const compose = async (id: string) => {
    try {
      const { url, firm } = await action.mutateAsync({ action: "link", id });
      const { data } = await refetch();
      const r = data?.find((q) => q.id === id);
      if (!r || !url || !firm) throw new Error("Demande introuvable");
      const text = { lang: asLang(r.language), firm, due: r.due_date, url, items: r.document_request_items.filter((i) => i.status === "missing") };
      setMail({ ...(r.sent_at ? reminderMail(text) : requestMail(text)), documentRequestId: id });
    } catch (e) { fail(e as Error); }
  };

  return (
    <section className="space-y-3" aria-label="Demandes de documents">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-medium">Demandes de documents</h3>
        <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAsking(true)}><Upload className="h-4 w-4" /> Demander des documents</Button>
      </div>
      {error && <p className="text-sm text-destructive">Les demandes n'ont pas pu être chargées. <button className="underline" onClick={() => refetch()}>Réessayer</button></p>}
      {requests.map((r) => <RequestCard key={r.id} request={r} onCompose={() => compose(r.id)} onFail={fail} />)}
      {asking && <DocumentRequestDialog client={client} deadline={deadline} onClose={() => setAsking(false)} onCreated={(id) => { setAsking(false); compose(id); }} />}
      <EmailComposer open={!!mail} onOpenChange={(open) => !open && setMail(null)} client={client} deadline={deadline} prepared={mail} />
    </section>
  );
}

function RequestCard({ request: r, onCompose, onFail }: { request: DocumentRequest; onCompose: () => void; onFail: (e: Error) => void }) {
  const { user } = useAuth();
  const action = useDocumentRequestAction();
  const confirmMail = useConfirmEmail();
  const canSend = useCanSendEmail();
  const { toast } = useToast();
  const [editing, setEditing] = useState<"date" | "cancel" | "renew" | null>(null);
  const today = format(new Date(), "yyyy-MM-dd"), open = r.status === "open";
  const todo = requestTodo(r, today, canSend);
  const opened = r.client_correspondence.find((m) => m.status === "opened" && m.created_by === user?.id);
  const missing = r.document_request_items.some((i) => i.status === "missing");
  const state = r.status === "complete" ? "Terminée" : r.status === "cancelled" ? "Annulée" : todo ? TODO_LABELS[todo] : "En attente du client";
  const reminders = Math.max(0, r.mails_sent - 1);
  const run = (body: Parameters<typeof action.mutate>[0], then?: (url?: string) => void) => action.mutate(body, { onSuccess: (d) => then?.(d.url), onError: onFail });
  const copy = (url?: string) => url && navigator.clipboard.writeText(url).then(() => toast({ title: "Lien copié" }), () => onFail(new Error("Le lien n'a pas pu être copié")));

  return (
    <Card>
      <CardContent className="space-y-3 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-medium">Pour le {day(r.due_date)} <Badge variant="outline" className={todo ? "border-amber-500 text-foreground" : "text-muted-foreground"}>{state}</Badge></div>
            <p className="text-xs text-muted-foreground">
              Créée le {day(r.created_at)}{r.sent_at ? ` · envoyée le ${day(r.sent_at)}` : " · pas encore envoyée"}
              {open && r.sent_at && (r.reminders ? ` · ${reminders} rappel${reminders > 1 ? "s" : ""} sur ${MAX_REMINDERS}` : " · rappels désactivés")}
            </p>
          </div>
          {open && (
            <div className="flex items-center gap-1">
              {(missing || !r.sent_at) && <Button size="sm" variant={todo === "send" || todo === "remind" ? "default" : "outline"} className="gap-1.5" disabled={action.isPending} onClick={onCompose}><Mail className="h-4 w-4" /> {r.sent_at ? "Relancer" : "Envoyer"}</Button>}
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" className="h-9 w-9" aria-label="Autres actions sur la demande"><MoreHorizontal className="h-4 w-4" /></Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onSelect={() => run({ action: "link", id: r.id }, copy)}><Copy className="mr-2 h-4 w-4" /> Copier le lien</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setEditing("date")}>Changer la date</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => run({ action: "update", id: r.id, reminders: !r.reminders })}>{r.reminders ? "Arrêter les rappels" : "Reprendre les rappels"}</DropdownMenuItem>
                  <DropdownMenuItem onSelect={() => setEditing("renew")}>Renouveler le lien</DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive" onSelect={() => setEditing("cancel")}>Annuler la demande</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>

        {open && opened && (
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            L'e-mail a été ouvert dans votre messagerie. L'avez-vous envoyé ?
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={confirmMail.isPending} onClick={() => confirmMail.mutate(opened.id, { onError: onFail })}>Oui, envoyé</Button>
          </p>
        )}
        {open && r.reminder_error && <p className="text-xs text-destructive">Rappel non envoyé : {r.reminder_error}</p>}
        {todo === "call" && (
          <p className="flex flex-wrap items-center gap-2 text-xs">
            {MAX_REMINDERS} rappels sont restés sans suite.
            <Button size="sm" variant="outline" className="h-7 text-xs" disabled={action.isPending} onClick={() => run({ action: "called", id: r.id })}>Appel fait</Button>
          </p>
        )}
        {editing === "date" && (
          <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); run({ action: "update", id: r.id, dueDate: String(new FormData(e.currentTarget).get("due")) }, () => setEditing(null)); }}>
            <Input name="due" type="date" required min={today} defaultValue={r.due_date} className="h-9 w-44" aria-label="Nouvelle date" />
            <Button size="sm" type="submit" disabled={action.isPending}>Enregistrer</Button>
            <Button size="sm" type="button" variant="ghost" onClick={() => setEditing(null)}>Annuler</Button>
          </form>
        )}

        <ul className="divide-y">
          {r.document_request_items.map((item) => <RequestItem key={item.id} item={item} open={open} onFail={onFail} onAskedAgain={onCompose} />)}
        </ul>
      </CardContent>
      <AlertDialog open={editing === "cancel" || editing === "renew"} onOpenChange={(o) => !o && setEditing(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{editing === "cancel" ? "Annuler cette demande ?" : "Renouveler le lien ?"}</AlertDialogTitle>
            <AlertDialogDescription>
              {editing === "cancel" ? "Le lien et les rappels s'arrêtent. Les documents déjà reçus restent dans le dossier." : "Le lien actuel cesse de fonctionner. Envoyez ensuite le nouveau lien au client."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Retour</AlertDialogCancel>
            <AlertDialogAction onClick={() => editing === "cancel" ? run({ action: "cancel", id: r.id }) : run({ action: "renew", id: r.id }, () => toast({ title: "Nouveau lien prêt", description: "Envoyez-le au client avec « Envoyer » ou « Relancer »." }))}>
              {editing === "cancel" ? "Annuler la demande" : "Renouveler"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function RequestItem({ item, open, onFail, onAskedAgain }: { item: DocumentRequest["document_request_items"][number]; open: boolean; onFail: (e: Error) => void; onAskedAgain: () => void }) {
  const action = useDocumentRequestAction();
  const [asking, setAsking] = useState(false);
  const [note, setNote] = useState("");
  const status = ITEM_STATUS[item.status as ItemStatus] ?? ITEM_STATUS.missing;
  const review = (accept: boolean, then?: () => void) => action.mutate({ action: "review", itemId: item.id, accept, note: accept ? null : note }, { onSuccess: then, onError: onFail });
  const view = async (path: string) => {
    const { data, error } = await supabase.storage.from("client-documents").createSignedUrl(path, 60);
    if (error || !data) return onFail(new Error("Le document n'a pas pu être ouvert"));
    window.open(data.signedUrl, "_blank", "noopener");
  };
  const answered = item.status === "received" || item.status === "not_available";

  return (
    <li className="space-y-1.5 py-2.5 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-2">
        <span className="min-w-0 flex-1 basis-48 break-words text-sm">{item.label}</span>
        <Badge variant="outline" className={status.className}>{status.label}</Badge>
        {open && item.status !== "accepted" && (
          <Button size="sm" variant={answered ? "default" : "ghost"} className="h-8 gap-1" disabled={action.isPending} aria-label={`${answered ? "Accepter" : "Reçu autrement"} : ${item.label}`} onClick={() => review(true)}>
            <Check className="h-4 w-4" /> {answered ? "Accepter" : "Reçu autrement"}
          </Button>
        )}
        {open && answered && <Button size="sm" variant="outline" className="h-8 gap-1" disabled={action.isPending} aria-label={`Redemander : ${item.label}`} onClick={() => setAsking(!asking)}><RotateCcw className="h-4 w-4" /> Redemander</Button>}
      </div>
      {item.client_note && <p className="break-words text-xs text-muted-foreground">Le client : « {item.client_note} »</p>}
      {item.note && item.status === "missing" && <p className="break-words text-xs text-muted-foreground">Redemandé : {item.note}</p>}
      {item.documents.map((d) => (
        <button key={d.id} onClick={() => view(d.file_path)} className="flex max-w-full items-center gap-2 rounded px-1 py-0.5 text-left text-xs hover:bg-muted">
          <FileText className="h-3.5 w-3.5 shrink-0 text-primary" /> <span className="truncate">{d.file_name}</span>
        </button>
      ))}
      {asking && (
        <form className="flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); review(false, () => { setAsking(false); setNote(""); onAskedAgain(); }); }}>
          <Input autoFocus required maxLength={500} className="h-9 min-w-48 flex-1" aria-label="Raison, visible pour le client" placeholder="Raison, visible pour le client…" value={note} onChange={(e) => setNote(e.target.value)} />
          <Button size="sm" type="submit" disabled={!note.trim() || action.isPending}>Continuer vers l'e-mail</Button>
        </form>
      )}
    </li>
  );
}
