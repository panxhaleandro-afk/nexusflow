import { useState } from "react";
import { CreditCard, Building2, Lock, ShieldCheck } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type PaymentMethod = "card" | "sepa";

interface PaymentMethodDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
  loading?: boolean;
}

export function PaymentMethodDialog({
  open,
  onOpenChange,
  onConfirm,
  loading = false,
}: PaymentMethodDialogProps) {
  const [method, setMethod] = useState<PaymentMethod>("card");
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [cardName, setCardName] = useState("");
  const [iban, setIban] = useState("");
  const [sepaName, setSepaName] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});

  const formatCardNumber = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 16);
    return digits.replace(/(.{4})/g, "$1 ").trim();
  };

  const formatExpiry = (v: string) => {
    const digits = v.replace(/\D/g, "").slice(0, 4);
    if (digits.length > 2) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
    return digits;
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (method === "card") {
      if (cardNumber.replace(/\s/g, "").length < 16) e.cardNumber = "Numéro de carte invalide";
      if (!/^\d{2}\/\d{2}$/.test(cardExpiry)) e.cardExpiry = "Format MM/AA";
      if (cardCvc.length < 3) e.cardCvc = "CVC invalide";
      if (cardName.trim().length < 2) e.cardName = "Nom requis";
    } else {
      if (iban.replace(/\s/g, "").length < 15) e.iban = "IBAN invalide";
      if (sepaName.trim().length < 2) e.sepaName = "Nom requis";
    }
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = () => {
    if (!validate()) return;
    onConfirm();
  };

  const resetForm = () => {
    setCardNumber("");
    setCardExpiry("");
    setCardCvc("");
    setCardName("");
    setIban("");
    setSepaName("");
    setErrors({});
    setMethod("card");
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!v) resetForm();
        onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md overflow-hidden">
        <AnimatePresence mode="wait">
          {open && (
            <motion.div
              key="payment-form"
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
            >
              <DialogHeader>
                <motion.div
                  className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  transition={{ delay: 0.1, type: "spring", stiffness: 260, damping: 18 }}
                >
                  <Lock className="h-6 w-6 text-primary" />
                </motion.div>
                <DialogTitle className="text-center">Mode de paiement</DialogTitle>
                <DialogDescription className="text-center">
                  Ajoutez un moyen de paiement pour démarrer votre essai gratuit.
                </DialogDescription>
              </DialogHeader>

              {/* Method toggle */}
              <div className="mt-4 grid grid-cols-2 gap-2">
                {([
                  { key: "card" as const, label: "Carte bancaire", icon: CreditCard },
                  { key: "sepa" as const, label: "SEPA / IBAN", icon: Building2 },
                ] as const).map(({ key, label, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => { setMethod(key); setErrors({}); }}
                    className={cn(
                      "flex items-center gap-2 rounded-lg border p-3 text-sm font-medium transition-all",
                      method === key
                        ? "border-primary bg-primary/5 text-primary shadow-sm"
                        : "border-border text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {label}
                  </button>
                ))}
              </div>

              {/* Form fields */}
              <AnimatePresence mode="wait">
                <motion.div
                  key={method}
                  initial={{ opacity: 0, x: method === "card" ? -12 : 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: method === "card" ? 12 : -12 }}
                  transition={{ duration: 0.2 }}
                  className="mt-4 space-y-3"
                >
                  {method === "card" ? (
                    <>
                      <div>
                        <Input
                          placeholder="1234 5678 9012 3456"
                          value={cardNumber}
                          onChange={(e) => setCardNumber(formatCardNumber(e.target.value))}
                          maxLength={19}
                          className={errors.cardNumber ? "border-destructive" : ""}
                        />
                        {errors.cardNumber && <p className="mt-1 text-xs text-destructive">{errors.cardNumber}</p>}
                      </div>
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <Input
                            placeholder="MM/AA"
                            value={cardExpiry}
                            onChange={(e) => setCardExpiry(formatExpiry(e.target.value))}
                            maxLength={5}
                            className={errors.cardExpiry ? "border-destructive" : ""}
                          />
                          {errors.cardExpiry && <p className="mt-1 text-xs text-destructive">{errors.cardExpiry}</p>}
                        </div>
                        <div>
                          <Input
                            placeholder="CVC"
                            value={cardCvc}
                            onChange={(e) => setCardCvc(e.target.value.replace(/\D/g, "").slice(0, 4))}
                            maxLength={4}
                            className={errors.cardCvc ? "border-destructive" : ""}
                          />
                          {errors.cardCvc && <p className="mt-1 text-xs text-destructive">{errors.cardCvc}</p>}
                        </div>
                      </div>
                      <div>
                        <Input
                          placeholder="Nom du titulaire"
                          value={cardName}
                          onChange={(e) => setCardName(e.target.value)}
                          className={errors.cardName ? "border-destructive" : ""}
                        />
                        {errors.cardName && <p className="mt-1 text-xs text-destructive">{errors.cardName}</p>}
                      </div>
                    </>
                  ) : (
                    <>
                      <div>
                        <Input
                          placeholder="BE68 5390 0754 7034"
                          value={iban}
                          onChange={(e) => setIban(e.target.value.toUpperCase())}
                          className={errors.iban ? "border-destructive" : ""}
                        />
                        {errors.iban && <p className="mt-1 text-xs text-destructive">{errors.iban}</p>}
                      </div>
                      <div>
                        <Input
                          placeholder="Nom du titulaire du compte"
                          value={sepaName}
                          onChange={(e) => setSepaName(e.target.value)}
                          className={errors.sepaName ? "border-destructive" : ""}
                        />
                        {errors.sepaName && <p className="mt-1 text-xs text-destructive">{errors.sepaName}</p>}
                      </div>
                    </>
                  )}
                </motion.div>
              </AnimatePresence>

              {/* Reassurance */}
              <motion.div
                className="mt-4 flex items-center gap-2 rounded-md bg-accent/50 px-3 py-2"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.3 }}
              >
                <ShieldCheck className="h-4 w-4 shrink-0 text-primary" />
                <p className="text-xs text-muted-foreground">
                  Aucun prélèvement pendant les 14 jours d'essai. Annulez à tout moment.
                </p>
              </motion.div>

              <DialogFooter className="mt-4 flex-col gap-2 sm:flex-col">
                <Button className="w-full gap-2" onClick={handleSubmit} disabled={loading}>
                  <Lock className="h-4 w-4" />
                  {loading ? "Activation…" : "Confirmer et démarrer l'essai gratuit"}
                </Button>
                <Button variant="ghost" className="w-full" onClick={() => onOpenChange(false)} disabled={loading}>
                  Annuler
                </Button>
              </DialogFooter>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}
