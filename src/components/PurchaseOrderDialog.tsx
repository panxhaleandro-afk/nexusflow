import { useState } from "react";
import { useSuppliers, useCreateSupplier } from "@/hooks/useSuppliers";
import { useClients } from "@/hooks/useClients";
import { useCreatePurchaseOrder, useNextPoNumber } from "@/hooks/usePurchaseOrders";
import { format } from "date-fns";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Plus, Trash2, ClipboardList } from "lucide-react";

interface Line {
  key: number;
  description: string;
  quantity: number;
  unit_price: number;
  vat_rate: number;
}

let lineKey = 0;
function newLine(): Line {
  return { key: ++lineKey, description: "", quantity: 1, unit_price: 0, vat_rate: 21 };
}

function formatCurrency(amount: number) {
  return `€${amount.toFixed(2)}`;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function PurchaseOrderDialog({ open, onOpenChange }: Props) {
  const { data: suppliers = [] } = useSuppliers();
  const { data: clients = [] } = useClients();
  const createSupplier = useCreateSupplier();
  const createPO = useCreatePurchaseOrder();
  const getNextPoNumber = useNextPoNumber();
  const { toast } = useToast();

  const [supplierId, setSupplierId] = useState("");
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [notes, setNotes] = useState("");
  const [deliveryDate, setDeliveryDate] = useState("");
  const [showNewSupplier, setShowNewSupplier] = useState(false);
  const [newSupplierName, setNewSupplierName] = useState("");
  const [newSupplierVat, setNewSupplierVat] = useState("");
  const [newSupplierEmail, setNewSupplierEmail] = useState("");

  const updateLine = (key: number, field: keyof Line, value: string | number) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
  };
  const removeLine = (key: number) => setLines((prev) => prev.filter((l) => l.key !== key));
  const addLine = () => setLines((prev) => [...prev, newLine()]);

  const subtotal = lines.reduce((s, l) => s + l.quantity * l.unit_price, 0);
  const vatAmount = lines.reduce((s, l) => s + l.quantity * l.unit_price * (l.vat_rate / 100), 0);
  const total = subtotal + vatAmount;

  const canSubmit = (supplierId || (showNewSupplier && newSupplierName.trim())) && lines.length > 0 && lines.every((l) => l.description.trim() && l.quantity > 0 && l.unit_price > 0);

  const handleCreate = async () => {
    if (!canSubmit) return;
    try {
      let finalSupplierId = supplierId;

      // If selecting a client (prefixed with "client_"), create a supplier from that client
      if (finalSupplierId.startsWith("client_")) {
        const clientId = finalSupplierId.replace("client_", "");
        const client = (clients as any[]).find((c: any) => c.id === clientId);
        if (client) {
          const created = await createSupplier.mutateAsync({
            company_name: client.company_name,
            vat_number: client.vat_number || undefined,
            address: client.address || undefined,
            postal_code: client.postal_code || undefined,
            city: client.city || undefined,
            country: client.country || undefined,
            email: client.email || undefined,
            phone: client.phone || undefined,
            contact_person: client.contact_person || undefined,
          });
          finalSupplierId = created.id;
        }
      }

      if (showNewSupplier && newSupplierName.trim()) {
        const created = await createSupplier.mutateAsync({
          company_name: newSupplierName.trim(),
          vat_number: newSupplierVat.trim() || undefined,
          email: newSupplierEmail.trim() || undefined,
        });
        finalSupplierId = created.id;
      }

      await createPO.mutateAsync({
        supplier_id: finalSupplierId,
        po_number: await getNextPoNumber(),
        issue_date: format(new Date(), "yyyy-MM-dd"),
        validity_date: deliveryDate || null,
        subtotal,
        vat_amount: vatAmount,
        total,
        notes: notes || undefined,
        lines: lines.map((l) => ({
          description: l.description,
          quantity: l.quantity,
          unit_price: l.unit_price,
          vat_rate: l.vat_rate,
          line_total: l.quantity * l.unit_price,
        })),
      });
      toast({ title: "Bon de commande créé" });
      onOpenChange(false);
      resetForm();
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const resetForm = () => {
    setSupplierId("");
    setLines([newLine()]);
    setNotes("");
    setDeliveryDate("");
    setShowNewSupplier(false);
    setNewSupplierName("");
    setNewSupplierVat("");
    setNewSupplierEmail("");
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) resetForm();
    onOpenChange(open);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Créer un bon de commande</DialogTitle>
          <DialogDescription>Créez un bon de commande à envoyer à un fournisseur pour commander des biens ou services.</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Supplier selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Fournisseur</Label>
              <Button variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => setShowNewSupplier(!showNewSupplier)}>
                {showNewSupplier ? "Sélectionner un existant" : "+ Nouveau fournisseur"}
              </Button>
            </div>
            {showNewSupplier ? (
              <div className="grid grid-cols-3 gap-2">
                <Input placeholder="Nom du fournisseur *" value={newSupplierName} onChange={(e) => setNewSupplierName(e.target.value)} />
                <Input placeholder="N° TVA" value={newSupplierVat} onChange={(e) => setNewSupplierVat(e.target.value)} />
                <Input placeholder="Email" value={newSupplierEmail} onChange={(e) => setNewSupplierEmail(e.target.value)} />
              </div>
            ) : (
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger><SelectValue placeholder="Sélectionner un fournisseur ou client…" /></SelectTrigger>
                <SelectContent>
                  {(suppliers as any[]).length > 0 && (
                    <>
                      <SelectItem value="_label_suppliers" disabled className="text-xs font-semibold text-muted-foreground">— Fournisseurs —</SelectItem>
                      {(suppliers as any[]).map((s: any) => (
                        <SelectItem key={s.id} value={s.id}>{s.company_name}</SelectItem>
                      ))}
                    </>
                  )}
                  {(clients as any[]).length > 0 && (
                    <>
                      <SelectItem value="_label_clients" disabled className="text-xs font-semibold text-muted-foreground">— Clients (utiliser comme fournisseur) —</SelectItem>
                      {(clients as any[]).map((c: any) => (
                        <SelectItem key={`client_${c.id}`} value={`client_${c.id}`}>{c.company_name}</SelectItem>
                      ))}
                    </>
                  )}
                </SelectContent>
              </Select>
            )}
          </div>

          <div className="space-y-2">
            <Label>Date de livraison souhaitée</Label>
            <Input type="date" value={deliveryDate} onChange={(e) => setDeliveryDate(e.target.value)} />
          </div>

          <div className="space-y-3">
            <Label>Lignes</Label>
            {lines.map((line, idx) => (
              <div key={line.key} className="grid grid-cols-12 gap-2 items-end">
                <div className="col-span-5">
                  {idx === 0 && <span className="text-xs text-muted-foreground">Description</span>}
                  <Input placeholder="Description…" value={line.description} onChange={(e) => updateLine(line.key, "description", e.target.value)} />
                </div>
                <div className="col-span-2">
                  {idx === 0 && <span className="text-xs text-muted-foreground">Quantité</span>}
                  <Input type="number" min={0} step={0.01} value={line.quantity || ""} onChange={(e) => updateLine(line.key, "quantity", parseFloat(e.target.value) || 0)} />
                </div>
                <div className="col-span-2">
                  {idx === 0 && <span className="text-xs text-muted-foreground">Prix unit.</span>}
                  <Input type="number" min={0} step={0.01} value={line.unit_price || ""} onChange={(e) => updateLine(line.key, "unit_price", parseFloat(e.target.value) || 0)} />
                </div>
                <div className="col-span-2">
                  {idx === 0 && <span className="text-xs text-muted-foreground">TVA %</span>}
                  <Select value={String(line.vat_rate)} onValueChange={(v) => updateLine(line.key, "vat_rate", parseInt(v))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="0">0%</SelectItem>
                      <SelectItem value="6">6%</SelectItem>
                      <SelectItem value="12">12%</SelectItem>
                      <SelectItem value="21">21%</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="col-span-1 flex justify-center">
                  <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={() => removeLine(line.key)} disabled={lines.length <= 1}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            ))}
            <Button variant="outline" size="sm" onClick={addLine} className="gap-1">
              <Plus className="h-3.5 w-3.5" /> Ajouter une ligne
            </Button>
          </div>

          <div className="space-y-2">
            <Label>Notes (optionnel)</Label>
            <Textarea placeholder="Conditions de livraison, remarques…" value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} />
          </div>

          <div className="space-y-1 text-sm border-t pt-3">
            <div className="flex justify-between"><span className="text-muted-foreground">Sous-total HTVA</span><span>{formatCurrency(subtotal)}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">TVA</span><span>{formatCurrency(vatAmount)}</span></div>
            <div className="flex justify-between font-bold border-t pt-1"><span>Total TTC</span><span>{formatCurrency(total)}</span></div>
          </div>

          <div className="flex gap-2 pt-2">
            <Button onClick={handleCreate} disabled={!canSubmit || createPO.isPending} className="gap-2">
              <ClipboardList className="h-4 w-4" />
              {createPO.isPending ? "Création…" : "Créer le bon de commande"}
            </Button>
            <Button variant="outline" onClick={() => handleOpenChange(false)}>Annuler</Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
