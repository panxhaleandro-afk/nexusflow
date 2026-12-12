import { useNavigate } from "react-router-dom";
import { FileClock, ArrowRight } from "lucide-react";
import { Alert, AlertTitle, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { pendingDraftInvoices } from "@/lib/draftInvoiceReminders";

type DraftInvoice = {
  id: string;
  status: string;
  issue_date: string;
  total: number | string;
  odoo_state?: string | null;
  odoo_sent_at?: string | null;
};

export function DraftInvoiceAlert({ invoices }: { invoices: DraftInvoice[] }) {
  const navigate = useNavigate();
  const drafts = pendingDraftInvoices(invoices);
  if (!drafts.length) return null;
  const total = drafts.reduce((sum, invoice) => sum + Number(invoice.total), 0);
  const oldest = drafts[0];
  return (
    <Alert className="border-primary/30 bg-primary/5">
      <FileClock className="h-4 w-4" />
      <AlertTitle>{drafts.length} facture{drafts.length > 1 ? "s" : ""} brouillon à envoyer</AlertTitle>
      <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p>{new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(total)} TTC en attente</p>
          {oldest && <p className="text-muted-foreground">Plus ancien brouillon : {oldest.issue_date.split("-").reverse().join("/")}</p>}
        </div>
        <Button variant="outline" size="sm" className="shrink-0 gap-2" onClick={() => navigate("/invoices?status=draft")}>
          Voir les brouillons <ArrowRight className="h-4 w-4" />
        </Button>
      </AlertDescription>
    </Alert>
  );
}