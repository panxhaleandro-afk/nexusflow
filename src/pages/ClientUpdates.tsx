import { useMemo, useState } from "react";
import { format, startOfMonth, subMonths } from "date-fns";
import { fr } from "date-fns/locale";
import { Mail, Search } from "lucide-react";
import { Link } from "react-router-dom";
import EmailComposer from "@/components/EmailComposer";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useConfirmEmail } from "@/hooks/useClientEmail";
import { updateFor, updateMonth, useClientUpdateState, useUpdateDraft } from "@/hooks/useClientUpdates";
import { useClients } from "@/hooks/useClients";
import { useDeadlines } from "@/hooks/useDeadlines";
import { useDocumentRequests } from "@/hooks/useDocumentRequests";
import { useFirmScope } from "@/hooks/useFirm";
import { useToast } from "@/hooks/use-toast";

const PAGE = 50;

/** Every month a draft for each client with something to report. The user checks and sends each one. */
export default function ClientUpdates() {
  const month = updateMonth();
  const clients = useClients(), deadlines = useDeadlines(), requests = useDocumentRequests();
  const { state, skip } = useClientUpdateState(month);
  const { manages } = useFirmScope();
  const { draft, prepare, preparing, close } = useUpdateDraft();
  const confirmMail = useConfirmEmail();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(PAGE);
  const fail = (e: Error) => toast({ title: "Action impossible", description: e.message, variant: "destructive" });

  const rows = useMemo(() => {
    const byClient = new Map<string, NonNullable<typeof deadlines.data>>();
    (deadlines.data ?? []).forEach((d) => d.client_id && byClient.set(d.client_id, [...(byClient.get(d.client_id) ?? []), d]));
    return (clients.data ?? []).filter((c) => c.status === "active" && c.email?.trim())
      .map((client) => ({ client, update: updateFor(client, byClient.get(client.id) ?? [], requests.data ?? [], true) }))
      .filter((r) => !r.update.empty);
  }, [clients.data, deadlines.data, requests.data]).filter((r) => manages(r.client.created_by));

  const handled = state.data?.handled;
  const todo = rows.filter((r) => !handled?.has(r.client.id));
  const skipped = rows.filter((r) => handled?.get(r.client.id) === "skipped");
  const query = search.trim().toLowerCase();
  const visible = todo.filter((r) => r.client.company_name.toLowerCase().includes(query));
  const sources = [clients, deadlines, requests, state];
  const now = new Date();

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Points clients</h1>
        <p className="text-sm text-muted-foreground">
          Un e-mail par client : ce qui a été terminé en {format(subMonths(startOfMonth(now), 1), "MMMM yyyy", { locale: fr })}, ce qui est en cours et ce qui arrive. Rien ne part sans vous.
        </p>
      </div>
      {sources.some((s) => s.error) ? (
        <Card><CardContent className="flex flex-wrap items-center gap-3 p-4 text-sm">
          <span className="text-destructive">Les points clients n'ont pas pu être chargés.</span>
          <Button size="sm" variant="outline" onClick={() => sources.forEach((s) => s.refetch())}>Réessayer</Button>
        </CardContent></Card>
      ) : sources.some((s) => s.isLoading) ? (
        <div className="flex justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-48 flex-1">
              <Search className="absolute left-2.5 top-3 h-4 w-4 text-muted-foreground" />
              <Input className="pl-8" placeholder="Rechercher un client…" aria-label="Rechercher un client" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <p className="text-sm text-muted-foreground" role="status">{rows.length - todo.length} sur {rows.length} traités ce mois-ci</p>
          </div>
          {visible.length === 0 ? (
            <p className="py-12 text-center text-muted-foreground">{query ? "Aucun résultat." : rows.length ? "Tout est traité pour ce mois." : "Rien à signaler ce mois-ci. Seuls les clients actifs avec une adresse e-mail apparaissent ici."}</p>
          ) : (
            <Card><ul className="divide-y">
              {visible.slice(0, shown).map(({ client, update }) => {
                const opened = state.data?.opened.get(client.id);
                const counts = [[update.done.length, "terminé"], [update.inProgress.length, "en cours"], [update.upcoming.length, "à venir"], [update.missing.length, "à recevoir"]] as const;
                return (
                  <li key={client.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                    <div className="min-w-0 flex-1 basis-52">
                      <Link className="text-sm font-medium underline-offset-2 hover:underline" to={`/clients/${client.id}`}>{client.company_name}</Link>
                      <p className="text-xs text-muted-foreground">{counts.filter(([n]) => n).map(([n, label]) => `${n} ${label}`).join(" · ")}</p>
                    </div>
                    {update.late.length > 0 && <Badge variant="outline" className="border-amber-500 text-foreground" title={update.late.join(", ")}>{update.late.length} en retard</Badge>}
                    {opened && <Button size="sm" variant="outline" disabled={confirmMail.isPending} aria-label={`Marquer comme envoyé : ${client.company_name}`} onClick={() => confirmMail.mutate(opened, { onError: fail })}>Marquer comme envoyé</Button>}
                    <Button size="sm" variant="ghost" disabled={skip.isPending} aria-label={`Passer : ${client.company_name}`} onClick={() => skip.mutate({ clientId: client.id }, { onError: fail })}>Passer</Button>
                    <Button size="sm" className="gap-1.5" variant={opened ? "outline" : "default"} disabled={preparing} aria-label={`Préparer l'e-mail : ${client.company_name}`} onClick={() => prepare(client, update, requests.data ?? [])}><Mail className="h-4 w-4" /> Préparer</Button>
                  </li>
                );
              })}
            </ul></Card>
          )}
          {visible.length > shown && <div className="text-center"><Button variant="ghost" onClick={() => setShown(shown + PAGE)}>Afficher plus ({visible.length - shown})</Button></div>}
          {skipped.length > 0 && (
            <details className="text-sm">
              <summary className="cursor-pointer text-muted-foreground">Passés ce mois-ci ({skipped.length})</summary>
              <ul className="mt-2 space-y-1">
                {skipped.map(({ client }) => <li key={client.id} className="flex items-center gap-2">{client.company_name} <Button size="sm" variant="ghost" className="h-7" aria-label={`Reprendre : ${client.company_name}`} onClick={() => skip.mutate({ clientId: client.id, undo: true }, { onError: fail })}>Reprendre</Button></li>)}
              </ul>
            </details>
          )}
        </>
      )}
      <EmailComposer open={!!draft} onOpenChange={(open) => !open && close()} client={draft?.client} prepared={draft?.mail} />
    </div>
  );
}
