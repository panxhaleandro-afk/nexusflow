import { ArrowDown, CheckCircle2, History, Send } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { recentOdooSendAlerts, transmissionInvoice, type OdooTransmission } from "@/lib/odooTransmissions";

const dateTime = new Intl.DateTimeFormat("fr-BE", { dateStyle: "medium", timeStyle: "short" });

function invoiceLabel(transmission: OdooTransmission) {
  const invoice = transmissionInvoice(transmission);
  return invoice?.odoo_name || invoice?.invoice_number || null;
}

export function OdooSentAlert({ transmissions }: { transmissions: OdooTransmission[] }) {
  const sent = recentOdooSendAlerts(transmissions);
  if (!sent.length) return null;
  const references = sent.map(invoiceLabel).filter(Boolean) as string[];
  const visibleReferences = references.slice(0, 2).join(", ");

  return (
    <Alert className="border-primary/30 bg-primary/5">
      <Send className="h-4 w-4" />
      <AlertTitle>{sent.length} facture{sent.length > 1 ? "s" : ""} envoyée{sent.length > 1 ? "s" : ""} via Odoo</AlertTitle>
      <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p>
          {visibleReferences || "Odoo a confirmé l’envoi au client."}{references.length > 2 ? ` et ${references.length - 2} autre(s)` : ""}
          {" "}au cours des sept derniers jours.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="shrink-0 gap-2"
          onClick={() => document.getElementById("odoo-transmission-history")?.scrollIntoView({ behavior: "smooth", block: "start" })}
        >
          Voir l’historique <ArrowDown className="h-4 w-4" />
        </Button>
      </AlertDescription>
    </Alert>
  );
}

const actionLabels: Record<string, string> = {
  push: "Transfert",
  sent: "Envoi",
  cancel: "Annulation",
  pull: "Synchronisation",
  test: "Connexion",
};

export function OdooTransmissionHistory({ transmissions, loading = false }: { transmissions: OdooTransmission[]; loading?: boolean }) {
  return (
    <Card id="odoo-transmission-history" className="scroll-mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><History className="h-4 w-4" /> Transmissions Odoo</CardTitle>
        <CardDescription>Transferts de brouillons, envois confirmés par Odoo, synchronisations et erreurs.</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Chargement de l’historique…</p>
        ) : transmissions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucune transmission Odoo enregistrée.</p>
        ) : (
          <ul className="divide-y divide-border">
            {transmissions.map((transmission) => {
              const reference = invoiceLabel(transmission);
              const client = transmissionInvoice(transmission)?.clients?.company_name;
              return (
                <li key={transmission.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={!transmission.ok ? "destructive" : transmission.action === "sent" ? "default" : "secondary"}>
                        {!transmission.ok ? "Erreur" : actionLabels[transmission.action] ?? transmission.action}
                      </Badge>
                      {reference && <span className="text-sm font-medium">{reference}</span>}
                      {client && <span className="text-sm text-muted-foreground">{client}</span>}
                    </div>
                    <p className="break-words text-sm text-muted-foreground">{transmission.message || "Aucun détail"}</p>
                  </div>
                  <time className="shrink-0 text-xs text-muted-foreground" dateTime={transmission.created_at}>
                    {dateTime.format(new Date(transmission.created_at))}
                  </time>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
