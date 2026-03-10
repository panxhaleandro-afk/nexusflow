import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Sparkles, Check } from "lucide-react";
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

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
            <Sparkles className="h-6 w-6 text-primary" />
          </div>
          <DialogTitle className="text-center">Passez au plan Pro</DialogTitle>
          <DialogDescription className="text-center">
            Débloquez tout le potentiel de NexusFlow avec le plan Pro.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2 py-2">
          {PRO_BENEFITS.map((benefit) => (
            <div key={benefit} className="flex items-center gap-2 text-sm">
              <Check className="h-4 w-4 text-primary shrink-0" />
              <span>{benefit}</span>
            </div>
          ))}
        </div>
        <p className="text-center text-sm font-medium text-primary">
          7 €/mois — Essai gratuit 14 jours
        </p>
        <DialogFooter className="flex-col gap-2 sm:flex-col">
          <Button
            className="w-full gap-2"
            onClick={() => {
              onOpenChange(false);
              navigate("/settings");
            }}
          >
            <Sparkles className="h-4 w-4" />
            Commencer l'essai gratuit
          </Button>
          <Button variant="ghost" className="w-full" onClick={() => onOpenChange(false)}>
            Plus tard
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function useUpgradeModal() {
  const [open, setOpen] = useState(false);
  return { open, setOpen, show: () => setOpen(true) };
}
