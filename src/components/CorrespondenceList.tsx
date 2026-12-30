import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { useConfirmEmail, useSendClientEmail } from "@/hooks/useClientEmail";
import type { ClientCorrespondence } from "@/hooks/useEmailTemplates";
import { canRetry, MAIL_STATUS, type MailStatus } from "@/lib/correspondence";

const TONES = {
  muted: "text-muted-foreground",
  good: "border-emerald-200 text-emerald-700",
  warn: "border-amber-500 text-foreground",
  bad: "border-destructive/50 text-destructive",
} as const;

export default function CorrespondenceList({ mails }: { mails: ClientCorrespondence[] }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const send = useSendClientEmail();
  const confirm = useConfirmEmail();
  const busy = send.isPending || confirm.isPending;
  const fail = (e: Error) => toast({ title: "Action impossible", description: e.message, variant: "destructive" });
  const retry = (id: string) => send.mutate({ retryId: id }, {
    onSuccess: (r) => toast({ title: `E-mail : ${MAIL_STATUS[r.status]?.label ?? r.status}`, description: r.error ?? undefined, variant: r.status === "failed" ? "destructive" : "default" }),
    onError: fail,
  });

  if (!mails.length) return <p className="py-8 text-center text-sm text-muted-foreground">Aucun e-mail pour l'instant</p>;
  return (
    <ul className="space-y-2">
      {mails.map((m) => {
        const status = MAIL_STATUS[m.status as MailStatus] ?? MAIL_STATUS.recorded;
        return (
          <li key={m.id}>
            <Card>
              <CardContent className="space-y-2 p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <p className="min-w-0 break-words text-sm font-medium">{m.subject}</p>
                  <Badge variant="outline" className={TONES[status.tone]}>{status.label}</Badge>
                </div>
                <p className="break-words text-xs text-muted-foreground">
                  À : {m.recipient_email || "—"} • {new Date(m.sent_at).toLocaleString("fr-BE", { dateStyle: "medium", timeStyle: "short" })}{m.document_id ? " • avec pièce jointe" : ""}
                </p>
                {(m.error || status.hint) && <p className="break-words text-xs text-muted-foreground">{[m.error, status.hint].filter(Boolean).join(" — ")}</p>}
                <p className="line-clamp-3 whitespace-pre-wrap break-words text-sm text-muted-foreground">{m.body}</p>
                {canRetry(m) && <Button size="sm" variant="outline" disabled={busy} onClick={() => retry(m.id)}>Réessayer</Button>}
                {m.status === "opened" && m.created_by === user?.id && (
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => confirm.mutate(m.id, { onError: fail })}>Marquer comme envoyé</Button>
                )}
              </CardContent>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
