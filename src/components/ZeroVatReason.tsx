import { useState } from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useInvoice, useUpdateInvoice } from "@/hooks/useInvoices";
import { useToast } from "@/hooks/use-toast";
import { suggestedZeroVatReason, ZERO_VAT_REASONS, type ZeroVatReason } from "../../supabase/functions/_shared/ublInvoice";

function suggestion(client: { country?: string | null; vat_number?: string | null } | null | undefined) {
  // An unknown country is reported when the file is built; here it only means there is nothing to propose.
  try { return client ? suggestedZeroVatReason(client) : null; } catch { return null; }
}

/** Peppol refuses 0% lines without a reason, and only the user knows it. */
export function useZeroVatReason(invoiceId: string | null) {
  const { data: invoice, error } = useInvoice(invoiceId ?? undefined);
  const update = useUpdateInvoice();
  const [choice, setChoice] = useState<ZeroVatReason | null>(null);
  const needed = (invoice?.invoice_lines ?? []).some((l) => Number(l.vat_rate) === 0);
  const reason = choice ?? (invoice?.zero_vat_reason as ZeroVatReason | null | undefined) ?? suggestion(invoice?.clients);
  return {
    needed, reason, setReason: setChoice, error,
    ready: !!invoice && (!needed || !!reason) && !update.isPending,
    save: async () => {
      if (invoice && needed && reason && reason !== invoice.zero_vat_reason) await update.mutateAsync({ id: invoice.id, zero_vat_reason: reason });
    },
  };
}

export function ZeroVatReasonField({ value, onChange }: { value: ZeroVatReason | null; onChange: (reason: ZeroVatReason) => void }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor="zero-vat-reason">Motif du 0 % de TVA</Label>
      <Select value={value ?? ""} onValueChange={(v) => onChange(v as ZeroVatReason)}>
        <SelectTrigger id="zero-vat-reason"><SelectValue placeholder="Choisissez le motif" /></SelectTrigger>
        <SelectContent>
          {Object.entries(ZERO_VAT_REASONS).map(([key, { label }]) => <SelectItem key={key} value={key}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      <p className="text-xs text-muted-foreground">Il figure sur la facture électronique et vaut pour toutes ses lignes à 0 %.</p>
    </div>
  );
}

/** Asked before the XML download; the caller mounts it with the invoice as key. */
export function ZeroVatReasonDialog({ invoiceId, onClose, onSaved }: { invoiceId: string; onClose: () => void; onSaved: () => void }) {
  const zeroVat = useZeroVatReason(invoiceId);
  const { toast } = useToast();
  const confirm = async () => {
    try {
      await zeroVat.save();
      onClose();
      onSaved();
    } catch (e) {
      toast({ title: "Motif non enregistré", description: (e as Error).message, variant: "destructive" });
    }
  };
  return (
    <AlertDialog open onOpenChange={(open) => !open && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Pourquoi 0 % de TVA ?</AlertDialogTitle>
          <AlertDialogDescription>La facture électronique doit indiquer le motif.</AlertDialogDescription>
        </AlertDialogHeader>
        <ZeroVatReasonField value={zeroVat.reason} onChange={zeroVat.setReason} />
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction disabled={!zeroVat.ready} onClick={(e) => { e.preventDefault(); void confirm(); }}>Télécharger</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
