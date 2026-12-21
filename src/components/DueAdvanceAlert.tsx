import { useNavigate } from "react-router-dom";
import { AlertCircle, ArrowRight } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { useClientPaymentOverview } from "@/hooks/useClientPayments";
import {
  dueAdvances,
  type BalanceClient,
  type CreditNoteRecord,
  type PaymentInvoice,
  type PaymentRecord,
} from "@/lib/clientPayments";

const eur = new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" });

export function DueAdvanceAlert({
  invoices,
  payments,
  creditNotes = [],
  clients = [],
  clientId,
  onAction,
}: {
  invoices: PaymentInvoice[];
  payments: PaymentRecord[];
  creditNotes?: CreditNoteRecord[];
  clients?: BalanceClient[];
  clientId?: string;
  onAction?: () => void;
}) {
  const navigate = useNavigate();
  const overview = useClientPaymentOverview(clientId);
  if (overview.isError) return <Alert variant="destructive"><AlertDescription>Vérification des acomptes indisponible. <Button variant="outline" size="sm" onClick={() => overview.refetch()}>Réessayer</Button></AlertDescription></Alert>;
  const items = overview.data?.advances ?? [];
  if (!items.length) return null;

  const totalDue = items.reduce((sum, item) => sum + item.remaining, 0);
  const preview = items
    .slice(0, 2)
    .map((item) => `${clientId ? item.invoiceNumber : `${item.clientName} (${item.invoiceNumber})`} — ${eur.format(item.remaining)}`)
    .join(" · ");

  const handleClick = () => {
    if (onAction) {
      onAction();
      return;
    }
    navigate(clientId ? `/clients/${clientId}?tab=payments` : "/invoices?tab=payments");
  };

  return (
    <Alert variant="destructive" className="bg-destructive/5">
      <AlertCircle className="h-4 w-4" />
      <AlertTitle>
        {items.length} acompte{items.length > 1 ? "s" : ""} dû{items.length > 1 ? "s" : ""} ({eur.format(totalDue)} TTC)
      </AlertTitle>
      <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p>{preview}{items.length > 2 ? ` et ${items.length - 2} autre(s)` : ""}</p>
        </div>
        <Button variant="outline" size="sm" className="shrink-0 gap-2 border-destructive/40 text-destructive hover:bg-destructive/10" onClick={handleClick}>
          Suivi des paiements <ArrowRight className="h-4 w-4" />
        </Button>
      </AlertDescription>
    </Alert>
  );
}