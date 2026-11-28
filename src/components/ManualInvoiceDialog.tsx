import { billingClientId, sourceDescription } from "../../supabase/functions/_shared/billingClient";
import { useState } from "react";
import { useClients } from "@/hooks/useClients";
import { useCreateInvoice, useNextInvoiceNumber } from "@/hooks/useInvoices";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Plus, Trash2, Receipt } from "lucide-react";

interface ManualLine {
  key: number;
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
}

let lineKey = 0;
function newLine(): ManualLine {
  return { key: ++lineKey, description: "", quantity: 1, unit_price: 0, vat_rate: 21 };
}


function formatCurrency(amount: number) {
  return `€${amount.toFixed(2)}`;
}

interface ManualInvoiceDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ManualInvoiceDialog({ open, onOpenChange }: ManualInvoiceDialogProps) {
  const { data: clients = [] } = useClients();
  const createInvoice = useCreateInvoice();
  const getNextInvoiceNumber = useNextInvoiceNumber();
  const { toast } = useToast();

  const [clientId, setClientId] = useState("");
  const [lines, setLines] = useState<ManualLine[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [isAdvance, setIsAdvance] = useState(false);

  const updateLine = (key: number, field: keyof ManualLine, value: string | number) => {
    setLines((prev) =>
      prev.map((l) => (l.key === key ? { ...l, [field]: value } : l))
    );
  };

  const removeLine = (key: number) => {
    setLines((prev) => prev.filter((l) => l.key !== key));
  };

  const addLine = () => setLines((prev) => [...prev, newLine()]);

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unit_price, 0);
  const vatAmount = lines.reduce((s, l) => s + l.quantity * l.unit_price * (l.vat_rate / 100), 0);
  const total = subtotal + vatAmount;

  const canSubmit = clientId && lines.length > 0 && lines.every((l) => l.description.trim() && l.quantity > 0 && l.unit_price > 0);

  const handleCreate = async () => {
    if (!canSubmit) return;
    try {
      // Calculate due_date from client's payment_delay_days
      const recipientId = billingClientId(clientId, clients);
      const selectedClient = clients.find((c) => c.id === recipientId);
      const delayDays = (selectedClient as any)?.payment_delay_days ?? 30;
      const issueDate = new Date();
      const dueDate = new Date(issueDate);
      dueDate.setDate(dueDate.getDate() + delayDays);

      await createInvoice.mutateAsync({
        client_id: recipientId,
        invoice_number: await getNextInvoiceNumber(),
        issue_date: format(issueDate, "yyyy-MM-dd"),
        due_date: format(dueDate, "yyyy-MM-dd"),
        subtotal,
        vat_amount: vatAmount,
        total,
        notes: notes || undefined,
        invoice_kind: isAdvance ? "advance" : "standard",
        lines: lines.map((l) => ({
          description: sourceDescription(l.description, clientId, recipientId, clients),
          quantity: l.quantity,
          unit_price: l.unit_price,
          vat_rate: l.vat_rate,
          line_total: l.quantity * l.unit_price,
        })),
      });
      toast({ title: "Facture créée avec succès" });
      onOpenChange(false);
      // Reset
      setClientId("");
      setLines([newLine()]);
      setNotes("");
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setClientId("");
      setLines([newLine()]);
      setNotes("");
    }
    onOpenChange(open);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Créer une facture manuelle</DialogTitle>
          <DialogDescription>
            Ajoutez des lignes personnalisées sans passer par les prestations enregistrées.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Client selector */}
          <div className="space-y-2">
            <Label>Client</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger>
                <SelectValue placeholder="Sélectionner un client…" />
              </SelectTrigger>
              <SelectContent>
                {clients.map((c: any) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.company_name}{c.billing_client_id ? ` → ${clients.find((target) => target.id === c.billing_client_id)?.company_name || "Société liée"}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Invoice lines */}
          <div className="space-y-3">
            <Label>Lignes de facture</Label>
            {lines.map((line, idx) => (
              <div key={line.key} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-5">
                  {idx === 0 && <span className="text-xs text-muted-foreground">Description</span>}
                  <Input
                    placeholder="Description…"
                    value={line.description}
                    onChange={(e) => updateLine(line.key, "description", e.target.value)}
                  />
                </div>
                <div className="col-span-2">
                  {idx === 0 && <span className="text-xs text-muted-foreground">Quantité</span>}
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    value={line.quantity || ""}
                    onChange={(e) => updateLine(line.key, "quantity", parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="col-span-2">
                  {idx === 0 && <span className="text-xs text-muted-foreground">Prix unit.</span>}
                  <Input
                    type="number"
                    min={0}
                    step={0.01}
                    value={line.unit_price || ""}
                    onChange={(e) => updateLine(line.key, "unit_price", parseFloat(e.target.value) || 0)}
                  />
                </div>
                <div className="col-span-2">
                  {idx === 0 && <span className="text-xs text-muted-foreground">TVA %</span>}
                  <Select
                    value={String(line.vat_rate)}
                    onValueChange={(v) => updateLine(line.key, "vat_rate", parseInt(v))}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">0%</SelectItem>
                      <SelectItem value="6">6%</SelectItem>
                      <SelectItem value="12">12%</SelectItem>
                      <SelectItem value="21">21%</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-1 flex justify-center">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => removeLine(line.key)}
                    disabled={lines.length <= 1}
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addLine} className="gap-1">
              <Plus className="h-3.5 w-3.5" /> Ajouter une ligne
            </Button>
          </div>

          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <input type="checkbox" checked={isAdvance} onChange={(e) => setIsAdvance(e.target.checked)} />
            Facture d'acompte (sera déduite de la facture finale)
          </label>

          {/* Notes */}
          <div className="space-y-2">
            <Label>Notes (optionnel)</Label>
            <Textarea
              placeholder="Remarques, conditions particulières…"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={2}
            />
          </div>

          {/* Totals */}
          <div className="space-y-1 text-sm border-t pt-3">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Sous-total HTVA</span>
              <span>{formatCurrency(subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">TVA</span>
              <span>{formatCurrency(vatAmount)}</span>
            </div>
            <div className="flex justify-between font-bold border-t pt-1">
              <span>Total TTC</span>
              <span>{formatCurrency(total)}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-2 pt-2">
            <Button onClick={handleCreate} disabled={!canSubmit || createInvoice.isPending} className="gap-2">
              <Receipt className="h-4 w-4" />
              {createInvoice.isPending ? "Création…" : "Créer la facture"}
            </Button>
            <Button variant="outline" onClick={() => handleOpenChange(false)}>
              Annuler
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
