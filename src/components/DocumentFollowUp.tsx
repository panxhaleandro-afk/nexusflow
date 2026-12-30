import { format, parseISO } from "date-fns";
import { Link } from "react-router-dom";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useCanSendEmail } from "@/hooks/useClientEmail";
import { useDocumentRequestAction, useDocumentRequests } from "@/hooks/useDocumentRequests";
import { useToast } from "@/hooks/use-toast";
import { requestTodo, TODO_LABELS } from "@/lib/requestState";

/** Document requests that wait for the user, not for the client. */
export default function DocumentFollowUp({ person, search }: { person: (id: string) => boolean; search: string }) {
  const { data = [], error } = useDocumentRequests();
  const canSend = useCanSendEmail();
  const action = useDocumentRequestAction();
  const { toast } = useToast();
  const today = format(new Date(), "yyyy-MM-dd");
  const rows = data.filter((r) => r.clients.status === "active" && person(r.created_by) && r.clients.company_name.toLowerCase().includes(search))
    .flatMap((r) => { const todo = requestTodo(r, today, canSend); return todo ? [{ r, todo }] : []; });
  if (error) return <p className="text-sm text-destructive">Les demandes de documents n'ont pas pu être chargées.</p>;
  if (!rows.length) return null;
  return (
    <section aria-labelledby="group-documents">
      <h2 id="group-documents" className="mb-2 text-sm font-semibold">Documents des clients <span className="font-normal text-muted-foreground">({rows.length})</span></h2>
      <Card><ul className="divide-y">
        {rows.map(({ r, todo }) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
            <div className="min-w-0 flex-1 basis-52">
              <Link className="text-sm font-medium underline-offset-2 hover:underline" to={`/clients/${r.client_id}?tab=documents`}>{r.clients.company_name}</Link>
              <p className="truncate text-xs text-muted-foreground">
                Pour le {format(parseISO(r.due_date), "dd/MM/yyyy")} · {r.document_request_items.filter((i) => todo === "check" ? i.status === "received" || i.status === "not_available" : i.status === "missing").map((i) => i.label).join(", ")}
              </p>
            </div>
            <Badge variant="outline" className="border-amber-500 text-foreground">{TODO_LABELS[todo]}</Badge>
            {todo === "call" && <Button size="sm" variant="outline" className="h-8" disabled={action.isPending} onClick={() => action.mutate({ action: "called", id: r.id }, { onError: (e) => toast({ title: "Action impossible", description: e.message, variant: "destructive" }) })}>Appel fait</Button>}
          </li>
        ))}
      </ul></Card>
    </section>
  );
}
