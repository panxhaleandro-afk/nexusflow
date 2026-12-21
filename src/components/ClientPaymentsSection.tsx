import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useClientPayments, useDeleteClientPayment, useClientPaymentOverview } from "@/hooks/useClientPayments";
import { useCreditNotes } from "@/hooks/useCreditNotes";
import {
  summarizeClientBalances,
  summarizeSingleClientBalance,
  type BalanceClient,
  type PaymentInvoice,
} from "@/lib/clientPayments";
import { DueAdvanceAlert } from "@/components/DueAdvanceAlert";
import { ClientPaymentDialog } from "@/components/ClientPaymentDialog";

const eur = new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" });
const methodLabels: Record<string, string> = {
  bank_transfer: "Virement",
  card: "Carte",
  cash: "Espèces",
  other: "Autre",
};

const fmtDate = (iso: string) => iso.split("-").reverse().join("/");

export function ClientPaymentsSection({
  clients,
  invoices,
  clientId,
}: {
  clients: BalanceClient[];
  invoices: PaymentInvoice[];
  clientId?: string;
}) {
  const navigate = useNavigate();
  const { toast } = useToast();
  const history = useClientPayments(clientId);
  const { data: payments = [], isLoading } = history;
  const creditQuery = useCreditNotes();
  const { data: creditNotes = [] } = creditQuery;
  const overview = useClientPaymentOverview(clientId);
  const deletePayment = useDeleteClientPayment();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [preselectedClientId, setPreselectedClientId] = useState<string | undefined>(clientId);

  const balances = overview.data?.balances ?? [];

  const totals = useMemo(() => {
    return balances.reduce(
      (acc, b) => ({
        invoiced: acc.invoiced + b.invoicedTotal,
        paid: acc.paid + b.paidTotal,
        remaining: acc.remaining + b.remainingBalance,
        dueAdvances: acc.dueAdvances + b.dueAdvanceTotal,
      }),
      { invoiced: 0, paid: 0, remaining: 0, dueAdvances: 0 }
    );
  }, [balances]);

  const openForClient = (targetId?: string) => {
    setPreselectedClientId(targetId ?? clientId);
    setDialogOpen(true);
  };

  const handleDelete = async (id: string) => {
    try {
      await deletePayment.mutateAsync(id);
      toast({ title: "Paiement supprimé" });
    } catch (err: any) {
      toast({ title: "Erreur", description: err?.message || "Suppression impossible.", variant: "destructive" });
    }
  };

  if (history.isError || overview.isError || creditQuery.isError) return (
    <div role="alert" className="rounded-lg border border-destructive p-4">Suivi des paiements indisponible.
      <Button variant="outline" className="ml-3" onClick={() => { history.refetch(); overview.refetch(); creditQuery.refetch(); }}>Réessayer</Button>
    </div>
  );
  if (overview.isLoading || isLoading || creditQuery.isLoading) return <p className="py-8 text-muted-foreground">Chargement des paiements…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-lg font-semibold">Suivi des paiements reçus</h2>
          <p className="text-sm text-muted-foreground">Montants facturés, paiements encaissés et solde restant par client.</p>
        </div>
        <Button onClick={() => openForClient(clientId)} className="gap-2 self-start sm:self-auto">
          <Plus className="h-4 w-4" /> Enregistrer un paiement
        </Button>
      </div>

      <DueAdvanceAlert
        invoices={invoices}
        payments={payments}
        creditNotes={creditNotes as any[]}
        clients={clients}
        clientId={clientId}
        onAction={() => openForClient(clientId)}
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Facturé (émis)</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{eur.format(totals.invoiced)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Paiements reçus</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-primary">{eur.format(totals.paid)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Solde restant</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{eur.format(totals.remaining)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Acomptes dus</CardTitle></CardHeader>
          <CardContent>
            <p className={`text-2xl font-bold ${totals.dueAdvances > 0 ? "text-destructive" : ""}`}>
              {eur.format(totals.dueAdvances)}
            </p>
          </CardContent>
        </Card>
      </div>
      <p className="text-xs text-muted-foreground">Les factures marquées payées (y compris depuis Odoo) sont comptées une seule fois. Les paiements libres réduisent le solde client ; associez un paiement à sa facture d’acompte pour solder son alerte. Aucun paiement n’est transmis à Odoo depuis cet écran.</p>
      {balances.some((b) => b.overpayment > 0) && <p className="text-sm text-primary">Crédit client disponible : {eur.format(balances.reduce((sum, b) => sum + b.overpayment, 0))}</p>}

      {!clientId && (
        <Card>
          <CardHeader><CardTitle className="text-base">Soldes par client</CardTitle></CardHeader>
          <CardContent className="p-0 overflow-x-auto">
            {balances.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucune facture émise ni paiement enregistré.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Client</TableHead>
                    <TableHead className="text-right">Facturé</TableHead>
                    <TableHead className="text-right">Reçu</TableHead>
                    <TableHead className="text-right">Solde restant</TableHead>
                    <TableHead>Acompte</TableHead>
                    <TableHead className="text-right">Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {balances.map((b) => (
                    <TableRow key={b.clientId}>
                      <TableCell className="font-medium">
                        <button type="button" className="hover:underline text-left" onClick={() => navigate(`/clients/${b.clientId}?tab=payments`)}>
                          {b.clientName}
                        </button>
                      </TableCell>
                      <TableCell className="text-right font-mono">{eur.format(b.invoicedTotal)}</TableCell>
                      <TableCell className="text-right font-mono">{eur.format(b.paidTotal)}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">{eur.format(b.remainingBalance)}</TableCell>
                      <TableCell>
                        {b.dueAdvanceCount > 0 ? (
                          <Badge variant="destructive">Acompte dû · {eur.format(b.dueAdvanceTotal)}</Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button variant="outline" size="sm" onClick={() => openForClient(b.clientId)}>+ Paiement</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle className="text-base">Historique des paiements reçus</CardTitle></CardHeader>
        <CardContent className="p-0 overflow-x-auto">
          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Chargement des paiements…</p>
          ) : payments.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Aucun paiement enregistré pour l’instant.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  {!clientId && <TableHead>Client</TableHead>}
                  <TableHead>Facture</TableHead>
                  <TableHead>Mode</TableHead>
                  <TableHead>Référence</TableHead>
                  <TableHead className="text-right">Montant</TableHead>
                  <TableHead className="text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {payments.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell>{fmtDate(p.payment_date)}</TableCell>
                    {!clientId && <TableCell className="font-medium">{p.clients?.company_name || "—"}</TableCell>}
                    <TableCell>
                      {p.invoices?.invoice_number ? (
                        <span>
                          {p.invoices.invoice_number}
                          {p.invoices.invoice_kind === "advance" && <Badge variant="outline" className="ml-1.5 text-xs">Acompte</Badge>}
                        </span>
                      ) : (
                        <span className="text-muted-foreground">Compte client</span>
                      )}
                    </TableCell>
                    <TableCell>{methodLabels[p.payment_method] || p.payment_method}</TableCell>
                    <TableCell className="text-muted-foreground">{p.reference || p.notes || "—"}</TableCell>
                    <TableCell className="text-right font-mono font-medium">{eur.format(Number(p.amount))}</TableCell>
                    <TableCell className="text-right">
                      <AlertDialog>
                        <AlertDialogTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label="Supprimer le paiement">
                            <Trash2 className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        </AlertDialogTrigger>
                        <AlertDialogContent>
                          <AlertDialogHeader>
                            <AlertDialogTitle>Supprimer ce paiement ?</AlertDialogTitle>
                            <AlertDialogDescription>
                              Le paiement de {eur.format(Number(p.amount))} du {fmtDate(p.payment_date)} sera supprimé et le solde du client sera recalculé.
                            </AlertDialogDescription>
                          </AlertDialogHeader>
                          <AlertDialogFooter>
                            <AlertDialogCancel>Annuler</AlertDialogCancel>
                            <AlertDialogAction onClick={() => handleDelete(p.id)}>Supprimer</AlertDialogAction>
                          </AlertDialogFooter>
                        </AlertDialogContent>
                      </AlertDialog>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ClientPaymentDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        clients={clients}
        invoices={invoices}
        payments={payments}
        creditNotes={creditNotes as any[]}
        fixedClientId={clientId}
        initialClientId={preselectedClientId}
      />
    </div>
  );
}