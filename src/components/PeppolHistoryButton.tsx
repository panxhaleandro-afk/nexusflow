import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { History, CheckCircle2, XCircle, Clock, AlertTriangle, Send } from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";

type Props = {
  invoiceId: string;
  invoiceNumber: string;
};

function statusBadge(status: string) {
  const map: Record<string, { label: string; className: string; Icon: typeof CheckCircle2 }> = {
    delivered: { label: "Livré", className: "bg-emerald-600 text-white border-transparent", Icon: CheckCircle2 },
    accepted: { label: "Accepté", className: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border-emerald-500/30", Icon: CheckCircle2 },
    sent: { label: "Envoyé", className: "bg-blue-500/15 text-blue-700 dark:text-blue-400 border-blue-500/30", Icon: Send },
    pending: { label: "En attente", className: "bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30", Icon: Clock },
    rejected: { label: "Rejeté", className: "bg-destructive/15 text-destructive border-destructive/30", Icon: XCircle },
    error: { label: "Erreur", className: "bg-destructive/15 text-destructive border-destructive/30", Icon: AlertTriangle },
  };
  const cfg = map[status] ?? { label: status, className: "bg-muted text-foreground", Icon: Clock };
  const Icon = cfg.Icon;
  return (
    <Badge variant="outline" className={`gap-1 text-xs ${cfg.className}`}>
      <Icon className="h-3 w-3" />
      {cfg.label}
    </Badge>
  );
}

export function PeppolHistoryButton({ invoiceId, invoiceNumber }: Props) {
  const [open, setOpen] = useState(false);

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["peppol_transmissions", invoiceId],
    enabled: open,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("peppol_transmissions")
        .select(
          "id, attempt_number, direction, provider, status, message_id, response_status, error, mlr_received_at, created_at, participant_id_receiver, document_type"
        )
        .eq("invoice_id", invoiceId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
  });

  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="text-muted-foreground hover:text-primary"
        onClick={() => setOpen(true)}
        title="Historique PEPPOL"
      >
        <History className="h-4 w-4" />
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Historique PEPPOL — {invoiceNumber}
            </DialogTitle>
            <DialogDescription>
              Tentatives d'envoi, identifiants de message et statut de livraison reçu via callback MLR.
            </DialogDescription>
          </DialogHeader>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : rows.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">
              Aucune transmission PEPPOL enregistrée pour cette facture.
            </p>
          ) : (
            <ScrollArea className="max-h-[60vh] pr-3">
              <ul className="space-y-3">
                {rows.map((r: any) => (
                  <li key={r.id} className="rounded-md border p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <Badge variant="outline" className="text-xs">Tentative #{r.attempt_number}</Badge>
                        {statusBadge(r.status)}
                        <span className="text-xs text-muted-foreground capitalize">{r.direction}</span>
                        <span className="text-xs text-muted-foreground">via {r.provider}</span>
                      </div>
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {new Date(r.created_at).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" })}
                      </span>
                    </div>
                    <div className="grid gap-1 text-xs sm:grid-cols-2">
                      {r.message_id && (
                        <div className="min-w-0">
                          <span className="text-muted-foreground">Message ID :</span>{" "}
                          <span className="font-mono break-all">{r.message_id}</span>
                        </div>
                      )}
                      {r.participant_id_receiver && (
                        <div className="min-w-0">
                          <span className="text-muted-foreground">Destinataire :</span>{" "}
                          <span className="font-mono break-all">{r.participant_id_receiver}</span>
                        </div>
                      )}
                      {typeof r.response_status === "number" && (
                        <div>
                          <span className="text-muted-foreground">Réponse HTTP :</span>{" "}
                          <span className="font-mono">{r.response_status}</span>
                        </div>
                      )}
                      {r.mlr_received_at && (
                        <div>
                          <span className="text-muted-foreground">MLR reçu :</span>{" "}
                          {new Date(r.mlr_received_at).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" })}
                        </div>
                      )}
                      {r.document_type && (
                        <div className="sm:col-span-2 min-w-0">
                          <span className="text-muted-foreground">Document :</span>{" "}
                          <span className="font-mono break-all">{r.document_type}</span>
                        </div>
                      )}
                    </div>
                    {r.error && (
                      <div className="text-xs text-destructive bg-destructive/5 border border-destructive/20 rounded px-2 py-1.5">
                        {r.error}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </ScrollArea>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
