import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Loader2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useOdooDelegation } from "@/hooks/useOdooDelegation";

const PAY: Record<string, string> = { paid: "Payé", in_payment: "En paiement", partial: "Partiel", not_paid: "Non payé", reversed: "Extournée" };
const STATE: Record<string, string> = { draft: "Brouillon", posted: "Validée", cancel: "Annulée" };

export function OdooInvoiceButton({ invoice }: { invoice: any }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const { data: delegated = false } = useOdooDelegation();

  if (invoice.odoo_move_id) {
    const label = invoice.odoo_name || `Brouillon #${invoice.odoo_move_id}`;
    const status = invoice.odoo_state === "posted" && invoice.odoo_payment_state ? PAY[invoice.odoo_payment_state] ?? invoice.odoo_payment_state : STATE[invoice.odoo_state] ?? invoice.odoo_state;
    return <Badge variant="outline" title={invoice.odoo_error || "Facturé dans Odoo"} className={invoice.odoo_error ? "whitespace-nowrap text-destructive" : "whitespace-nowrap"}>Odoo : {label}{status ? ` (${status})` : ""}{invoice.odoo_error ? " — À vérifier" : ""}</Badge>;
  }
  if (invoice.status !== "draft" || !delegated) return null;

  const send = async () => {
    setBusy(true);
    const { data, error } = await supabase.functions.invoke("odoo", { body: { action: "push", invoice_id: invoice.id } });
    setBusy(false);
    qc.invalidateQueries({ queryKey: ["invoices"] });
    if (error || !data?.ok) toast({ title: "Envoi vers Odoo impossible", description: data?.error ?? error?.message, variant: "destructive" });
    else toast({ title: "Envoyée vers Odoo", description: `Brouillon créé dans Odoo${data.attachments ? `, ${data.attachments} pièce(s) jointe(s)` : ""}. Validez-la dans Odoo pour obtenir le numéro officiel.` });
  };

  return (
    <Button variant="outline" size="sm" className="gap-1.5" onClick={send} disabled={busy} title={invoice.odoo_error ? `Dernière erreur : ${invoice.odoo_error}` : "Envoyer vers Odoo"} aria-label={`Envoyer la facture ${invoice.invoice_number} vers Odoo`}>
      {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />} Odoo
    </Button>
  );
}
