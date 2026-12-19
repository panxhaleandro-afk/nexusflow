import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useCreateClientPayment } from "@/hooks/useClientPayments";
import {
  invoiceRemainingAmount,
  localTodayIso,
  type BalanceClient,
  type CreditNoteRecord,
  type PaymentInvoice,
  type PaymentRecord,
} from "@/lib/clientPayments";

const eur = new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" });

export function ClientPaymentDialog({
  open,
  onOpenChange,
  clients,
  invoices,
  payments,
  creditNotes,
  fixedClientId,
  initialClientId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: BalanceClient[];
  invoices: PaymentInvoice[];
  payments: PaymentRecord[];
  creditNotes: CreditNoteRecord[];
  fixedClientId?: string;
  initialClientId?: string;
}) {
  const { toast } = useToast();
  const createPayment = useCreateClientPayment();
  const [clientId, setClientId] = useState(fixedClientId || initialClientId || "");
  const [invoiceId, setInvoiceId] = useState("none");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(localTodayIso());
  const [method, setMethod] = useState("bank_transfer");
  const [reference, setReference] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!open) return;
    setClientId(fixedClientId || initialClientId || clients[0]?.id || "");
    setInvoiceId("none");
    setAmount("");
    setPaymentDate(localTodayIso());
    setMethod("bank_transfer");
    setReference("");
    setNotes("");
  }, [open, fixedClientId, initialClientId, clients]);

  const clientInvoices = useMemo(
    () =>
      invoices
        .filter((i) => i.client_id === clientId && i.status === "sent")
        .map((inv) => ({ inv, remaining: invoiceRemainingAmount(inv, payments, creditNotes) }))
        .filter((item) => item.remaining > 0),
    [invoices, payments, creditNotes, clientId]
  );

  const handleInvoiceChange = (value: string) => {
    setInvoiceId(value);
    const chosen = clientInvoices.find((item) => item.inv.id === value);
    if (chosen && !amount) {
      setAmount(chosen.remaining.toFixed(2));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number(amount.replace(",", "."));
    if (!clientId) {
      toast({ title: "Sélectionnez un client", variant: "destructive" });
      return;
    }
    if (!Number.isFinite(parsed) || parsed <= 0) {
      toast({ title: "Montant invalide", description: "Saisissez un montant supérieur à 0.", variant: "destructive" });
      return;
    }
    try {
      await createPayment.mutateAsync({
        client_id: clientId,
        invoice_id: invoiceId === "none" ? null : invoiceId,
        amount: parsed,
        payment_date: paymentDate,
        payment_method: method,
        reference,
        notes,
      });
      toast({ title: "Paiement enregistré" });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Erreur", description: err?.message || "Impossible d'enregistrer le paiement.", variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Enregistrer un paiement reçu</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!fixedClientId && (
            <div className="space-y-1.5">
              <Label htmlFor="pay-client">Client</Label>
              <Select value={clientId} onValueChange={(v) => { setClientId(v); setInvoiceId("none"); }}>
                <SelectTrigger id="pay-client"><SelectValue placeholder="Choisir un client" /></SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="pay-invoice">Facture ou acompte (optionnel)</Label>
            <Select value={invoiceId} onValueChange={handleInvoiceChange}>
              <SelectTrigger id="pay-invoice"><SelectValue placeholder="Paiement libre (compte client)" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Paiement libre (compte client)</SelectItem>
                {clientInvoices.map(({ inv, remaining }) => (
                  <SelectItem key={inv.id} value={inv.id}>
                    {inv.invoice_number}{inv.invoice_kind === "advance" ? " (Acompte)" : ""} — reste {eur.format(remaining)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pay-amount">Montant reçu (€ TTC)</Label>
              <Input
                id="pay-amount"
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="0.00"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-date">Date de réception</Label>
              <Input id="pay-date" type="date" required value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="pay-method">Mode de paiement</Label>
              <Select value={method} onValueChange={setMethod}>
                <SelectTrigger id="pay-method"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="bank_transfer">Virement bancaire</SelectItem>
                  <SelectItem value="card">Carte</SelectItem>
                  <SelectItem value="cash">Espèces</SelectItem>
                  <SelectItem value="other">Autre</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="pay-ref">Référence / Communication</Label>
              <Input id="pay-ref" placeholder="Ex. +++123/4567/89012+++" value={reference} onChange={(e) => setReference(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pay-notes">Notes (optionnel)</Label>
            <Input id="pay-notes" placeholder="Ex. Acompte Q4 reçu" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={createPayment.isPending}>
              {createPayment.isPending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}