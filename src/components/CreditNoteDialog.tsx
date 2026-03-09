import { useState, useEffect } from "react";
import { useInvoice } from "@/hooks/useInvoices";
import { useCreateCreditNote, useNextCreditNoteNumber } from "@/hooks/useCreditNotes";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { FileX, Loader2 } from "lucide-react";

interface CreditNoteLine {
  key: number;
  selected: boolean;
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
}

function formatCurrency(amount: number) {
  return `€${amount.toFixed(2)}`;
}

interface CreditNoteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: string | null;
}

export default function CreditNoteDialog({ open, onOpenChange, invoiceId }: CreditNoteDialogProps) {
  const { data: invoice, isLoading: loadingInvoice } = useInvoice(invoiceId ?? undefined);
  const createCreditNote = useCreateCreditNote();
  const getNextNumber = useNextCreditNoteNumber();
  const { toast } = useToast();

  const [lines, setLines] = useState<CreditNoteLine[]>([]);
  const [reason, setReason] = useState("");

  // Pre-fill lines from invoice
  useEffect(() => {
    if (invoice && (invoice as any).invoice_lines) {
      setLines(
        (invoice as any).invoice_lines.map((l: any, i: number) => ({
          key: i,
          selected: true,
          description: l.description,
          quantity: Number(l.quantity),
          unit_price: Number(l.unit_price),
          vat_rate: Number(l.vat_rate),
        }))
      );
    }
  }, [invoice]);

  const toggleLine = (key: number) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, selected: !l.selected } : l)));
  };

  const updateLine = (key: number, field: keyof CreditNoteLine, value: number) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
  };

  const selectedLines = lines.filter((l) => l.selected);
  const subtotal = selectedLines.reduce((s, l) => s + l.quantity * l.unit_price, 0);
  const vatAmount = selectedLines.reduce((s, l) => s + l.quantity * l.unit_price * (l.vat_rate / 100), 0);
  const total = subtotal + vatAmount;

  const canSubmit = selectedLines.length > 0 && selectedLines.every((l) => l.quantity > 0 && l.unit_price > 0);

  const handleCreate = async () => {
    if (!canSubmit || !invoiceId) return;
    try {
      const cnNumber = await getNextNumber();
      await createCreditNote.mutateAsync({
        invoice_id: invoiceId,
        credit_note_number: cnNumber,
        issue_date: format(new Date(), "yyyy-MM-dd"),
        reason: reason || undefined,
        subtotal,
        vat_amount: vatAmount,
        total,
        lines: selectedLines.map((l) => ({
          description: l.description,
          quantity: l.quantity,
          unit_price: l.unit_price,
          vat_rate: l.vat_rate,
          line_total: l.quantity * l.unit_price,
        })),
      });
      toast({ title: "Note de crédit créée avec succès" });
      onOpenChange(false);
      setReason("");
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setReason("");
      setLines([]);
    }
    onOpenChange(open);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileX className="h-5 w-5" /> Créer une note de crédit
          </DialogTitle>
          <DialogDescription>
            {invoice
              ? `Facture ${(invoice as any).invoice_number} — ${(invoice as any).clients?.company_name || "—"}`
              : "Chargement…"}
          </DialogDescription>
        </DialogHeader>

        {loadingInvoice ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-4">
            {/* Reason */}
            <div className="space-y-2">
              <Label>Motif de la note de crédit</Label>
              <Textarea
                placeholder="Ex: erreur de facturation, retour marchandise…"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                rows={2}
              />
            </div>

            {/* Lines selection */}
            <div className="space-y-3">
              <Label>Lignes à créditer</Label>
              <div className="border rounded-md divide-y">
                {lines.map((line) => (
                  <div key={line.key} className="flex items-center gap-3 p-3">
                    <Checkbox
                      checked={line.selected}
                      onCheckedChange={() => toggleLine(line.key)}
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{line.description}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="w-20">
                        <Input
                          type="number"
                          min={0}
                          step={0.01}
                          value={line.quantity || ""}
                          onChange={(e) => updateLine(line.key, "quantity", parseFloat(e.target.value) || 0)}
                          disabled={!line.selected}
                          className="h-8 text-xs"
                        />
                      </div>
                      <span className="text-xs text-muted-foreground">×</span>
                      <div className="w-24">
                        <Input
                          type="number"
                          min={0}
                          step={0.01}
                          value={line.unit_price || ""}
                          onChange={(e) => updateLine(line.key, "unit_price", parseFloat(e.target.value) || 0)}
                          disabled={!line.selected}
                          className="h-8 text-xs"
                        />
                      </div>
                      <span className="text-xs text-muted-foreground">{line.vat_rate}%</span>
                    </div>
                  </div>
                ))}
              </div>
              {lines.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">Aucune ligne de facture trouvée.</p>
              )}
            </div>

            {/* Totals */}
            <div className="space-y-1 text-sm border-t pt-3">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Sous-total HTVA</span>
                <span className="text-destructive">-{formatCurrency(subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">TVA</span>
                <span className="text-destructive">-{formatCurrency(vatAmount)}</span>
              </div>
              <div className="flex justify-between font-bold border-t pt-1">
                <span>Total note de crédit</span>
                <span className="text-destructive">-{formatCurrency(total)}</span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex gap-2 pt-2">
              <Button
                onClick={handleCreate}
                disabled={!canSubmit || createCreditNote.isPending}
                variant="destructive"
                className="gap-2"
              >
                <FileX className="h-4 w-4" />
                {createCreditNote.isPending ? "Création…" : "Créer la note de crédit"}
              </Button>
              <Button variant="outline" onClick={() => handleOpenChange(false)}>
                Annuler
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
