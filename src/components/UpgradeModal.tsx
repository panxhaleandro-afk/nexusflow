import { useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, Check } from "lucide-react";
import confetti from "canvas-confetti";
import { motion, AnimatePresence } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PRO_BENEFITS = [
  "Clients illimités",
  "Deadlines & rappels automatiques",
  "Analyses de facturation avancées",
  "Module dépenses & conseiller financier IA",
  "Stockage 2 GB",
];

interface UpgradeModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function UpgradeModal({ open, onOpenChange }: UpgradeModalProps) {
  const navigate = useNavigate();

  const fireConfetti = useCallback(() => {
    const end = Date.now() + 600;
    const colors = ["hsl(var(--primary))", "#fbbf24", "#34d399", "#60a5fa"];
    (function frame() {
      confetti({ particleCount: 3, angle: 60, spread: 55, origin: { x: 0, y: 0.7 }, colors });
      confetti({ particleCount: 3, angle: 120, spread: 55, origin: { x: 1, y: 0.7 }, colors });
      if (Date.now() < end) requestAnimationFrame(frame);
    })();
  }, []);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md overflow-hidden">
        <AnimatePresence>
          {open && (
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            >
              <DialogHeader>
                <motion.div
                  className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10"
                  initial={{ scale: 0, rotate: -45 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ delay: 0.15, type: "spring", stiffness: 260, damping: 18 }}
                >
                  <Sparkles className="h-6 w-6 text-primary" />
                </motion.div>
                <DialogTitle className="text-center">Passez au plan Pro</DialogTitle>
                <DialogDescription className="text-center">
                  Débloquez tout le potentiel de NexusFlow avec le plan Pro.
                </DialogDescription>
              </DialogHeader>

              <div className="space-y-2 py-2">
                {PRO_BENEFITS.map((benefit, i) => (
                  <motion.div
                    key={benefit}
                    className="flex items-center gap-2 text-sm"
                    initial={{ opacity: 0, x: -16 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: 0.2 + i * 0.07, duration: 0.3, ease: "easeOut" }}
                  >
                    <motion.div
                      initial={{ scale: 0 }}
                      animate={{ scale: 1 }}
                      transition={{ delay: 0.25 + i * 0.07, type: "spring", stiffness: 300, damping: 15 }}
                    >
                      <Check className="h-4 w-4 text-primary shrink-0" />
                    </motion.div>
                    <span>{benefit}</span>
                  </motion.div>
                ))}
              </div>

              <motion.p
                className="text-center text-sm font-medium text-primary"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 0.55, duration: 0.3 }}
              >
                7 €/mois — Essai gratuit 14 jours
              </motion.p>

              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.6, duration: 0.3 }}
              >
                <DialogFooter className="flex-col gap-2 sm:flex-col mt-4">
                  <Button
                    className="w-full gap-2"
                    onClick={() => {
                      fireConfetti();
                      setTimeout(() => {
                        onOpenChange(false);
                        navigate("/settings");
                      }, 700);
                    }}
                  >
                    <Sparkles className="h-4 w-4" />
                    Commencer l'essai gratuit
                  </Button>
                  <Button variant="ghost" className="w-full" onClick={() => onOpenChange(false)}>
                    Plus tard
                  </Button>
                </DialogFooter>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </DialogContent>
    </Dialog>
  );
}

export function useUpgradeModal() {
  const [open, setOpen] = useState(false);
  return { open, setOpen, show: () => setOpen(true) };
}
