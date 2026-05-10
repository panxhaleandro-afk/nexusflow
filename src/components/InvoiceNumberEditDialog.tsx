import { useEffect, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";

/**
 * Normalize a free-form invoice number entry into the canonical AAAA-NNN format.
 * - Trims surrounding whitespace
 * - Accepts separators `-`, `_`, `/`, space, or no separator between year and sequence
 * - Pads the sequence to at least 3 digits with leading zeros (preserves longer sequences)
 * - Returns the trimmed input unchanged if it does not match the year+sequence shape
 */
export function normalizeInvoiceNumber(raw: string): string {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return "";
  const m = trimmed.match(/^(\d{4})[\s\-_/]*?(\d{1,})$/);
  if (!m) return trimmed;
  const [, year, seq] = m;
  const padded = seq.padStart(3, "0");
  return `${year}-${padded}`;
}

export interface InvoiceNumberEditDialogProps {
  open: boolean;
  originalNumber: string;
  /** Other invoice numbers used in the system (excluding the one being edited). */
  otherInvoiceNumbers: string[];
  saving?: boolean;
  onClose: () => void;
  onSave: (next: string) => void | Promise<void>;
}

export function InvoiceNumberEditDialog({
  open,
  originalNumber,
  otherInvoiceNumbers,
  saving = false,
  onClose,
  onSave,
}: InvoiceNumberEditDialogProps) {
  const [value, setValue] = useState(originalNumber);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  useEffect(() => {
    if (open) {
      setValue(originalNumber);
      setConfirmCancelOpen(false);
    }
  }, [open, originalNumber]);

  const trimmed = value.trim();
  const normalized = normalizeInvoiceNumber(trimmed);
  const formatOk = /^\d{4}-\d{3,}$/.test(normalized);
  const isDuplicate = !!normalized && normalized !== originalNumber && otherInvoiceNumbers.some(
    (n) => n?.toLowerCase() === normalized.toLowerCase()
  );
  const unchanged = normalized === originalNumber;
  const hasUnsavedChanges = trimmed !== originalNumber;
  const willNormalize = !!trimmed && normalized !== trimmed && formatOk;

  const previewState = !trimmed
    ? { color: "text-muted-foreground", msg: "Saisissez un numéro pour voir l'aperçu." }
    : !formatOk
      ? { color: "text-destructive", msg: "Format invalide — utilisez AAAA-NNN." }
      : unchanged
        ? { color: "text-muted-foreground", msg: "Aucun changement par rapport à la valeur actuelle." }
        : isDuplicate
          ? { color: "text-destructive", msg: "Numéro déjà utilisé par une autre facture." }
          : willNormalize
            ? { color: "text-emerald-600", msg: `Numéro valide. Sera enregistré sous : ${normalized}.` }
            : { color: "text-emerald-600", msg: "Numéro valide et disponible." };

  const tryClose = () => {
    if (hasUnsavedChanges) {
      setConfirmCancelOpen(true);
    } else {
      onClose();
    }
  };

  const handleSave = () => {
    if (saving || unchanged || !formatOk || isDuplicate) return;
    void onSave(normalized);
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          if (o) return;
          tryClose();
        }}
      >
        <DialogContent className="max-w-md" aria-describedby="invoice-number-edit-help">
          <DialogHeader>
            <DialogTitle>Modifier le numéro de facture</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="invoice-number-edit">Numéro</Label>
              <Input
                id="invoice-number-edit"
                value={value}
                onChange={(e) => setValue(e.target.value)}
                placeholder="AAAA-NNN"
                autoFocus
                aria-invalid={!!trimmed && !unchanged && (!formatOk || isDuplicate)}
                aria-describedby="invoice-number-edit-help invoice-number-edit-preview"
                onKeyDown={(e) => { if (e.key === "Enter") handleSave(); }}
              />
              <p id="invoice-number-edit-help" className="text-xs text-muted-foreground">
                Format conseillé : <span className="font-mono">AAAA-NNN</span> (ex. {new Date().getFullYear()}-001). Le numéro doit être unique.
              </p>
            </div>

            <div
              id="invoice-number-edit-preview"
              role="status"
              aria-live="polite"
              className="rounded-md border bg-muted/40 p-3 space-y-2"
            >
              <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Aperçu</p>
              <div className="flex items-center gap-2 text-sm">
                <Badge variant="outline" className="font-mono">{originalNumber || "—"}</Badge>
                <span className="text-muted-foreground" aria-hidden="true">→</span>
                <Badge className="font-mono">{(formatOk ? normalized : trimmed) || "—"}</Badge>
              </div>
              <p className={`text-xs ${previewState.color}`}>{previewState.msg}</p>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setValue(originalNumber)}
                disabled={saving || unchanged}
              >
                Restaurer la valeur originale
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={tryClose} disabled={saving}>Annuler</Button>
                <Button
                  onClick={handleSave}
                  disabled={saving || unchanged || !formatOk || isDuplicate}
                >
                  {saving ? "Enregistrement..." : "Enregistrer"}
                </Button>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <AlertDialog open={confirmCancelOpen} onOpenChange={setConfirmCancelOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Annuler les modifications ?</AlertDialogTitle>
            <AlertDialogDescription>
              Vous avez une saisie non enregistrée ({originalNumber || "—"} → {trimmed || "—"}). Si vous fermez maintenant, elle sera perdue.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Continuer la modification</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmCancelOpen(false);
                onClose();
              }}
            >
              Abandonner les modifications
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export default InvoiceNumberEditDialog;
