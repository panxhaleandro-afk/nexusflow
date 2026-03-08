import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { Download } from "lucide-react";
import type { VatReturnData, VatGridCase } from "@/lib/intervat/types";
import { downloadVatReturnFile } from "@/lib/intervat/vatReturnXml";

/** Standard Belgian VAT grid cases for a periodic return */
const DEFAULT_CASES = [
  { caseNumber: "00", label: "Chiffre d'affaires" },
  { caseNumber: "01", label: "Opérations soumises à 6%" },
  { caseNumber: "02", label: "Opérations soumises à 12%" },
  { caseNumber: "03", label: "Opérations soumises à 21%" },
  { caseNumber: "44", label: "Services intracom." },
  { caseNumber: "45", label: "Opérations triangulaires" },
  { caseNumber: "46", label: "Livraisons intracom. exemptées" },
  { caseNumber: "47", label: "Autres opérations exemptées" },
  { caseNumber: "48", label: "Notes de crédit émises" },
  { caseNumber: "49", label: "Notes de crédit reçues" },
  { caseNumber: "54", label: "TVA due (cases 01-03)" },
  { caseNumber: "55", label: "TVA due - cocontractant" },
  { caseNumber: "56", label: "TVA due - intracom." },
  { caseNumber: "57", label: "TVA due - importation" },
  { caseNumber: "59", label: "TVA déductible" },
  { caseNumber: "61", label: "Régularisations en faveur de l'État" },
  { caseNumber: "62", label: "Régularisations en faveur du déclarant" },
  { caseNumber: "71", label: "TVA due (total)" },
  { caseNumber: "72", label: "TVA déductible (total)" },
];

interface IntervatExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deadline: any;
  clientVatNumber?: string;
  clientName?: string;
}

export default function IntervatExportDialog({
  open,
  onOpenChange,
  deadline,
  clientVatNumber,
  clientName,
}: IntervatExportDialogProps) {
  const { toast } = useToast();
  const [gridValues, setGridValues] = useState<Record<string, number>>({});

  // Parse period from deadline title (e.g. "TVA Q1 2026" or "TVA M03 2026")
  const title = deadline?.title || "";
  const isMonthly = /M\d{2}/.test(title);
  const periodMatch = title.match(/(M(\d{2})|Q(\d))\s*(\d{4})/);
  const year = periodMatch ? parseInt(periodMatch[4]) : new Date().getFullYear();
  const periodNumber = periodMatch
    ? isMonthly
      ? parseInt(periodMatch[2])
      : parseInt(periodMatch[3])
    : 1;

  const handleExport = () => {
    const vatNum = clientVatNumber?.replace(/[^0-9]/g, "") || "";
    if (!vatNum) {
      toast({ title: "Numéro de TVA manquant", variant: "destructive" });
      return;
    }

    const gridCases: VatGridCase[] = Object.entries(gridValues)
      .filter(([, amount]) => amount !== 0)
      .map(([caseNumber, amount]) => ({ caseNumber, amount }));

    const data: VatReturnData = {
      declarantVatNumber: vatNum,
      period: isMonthly ? `${year}-${String(periodNumber).padStart(2, "0")}` : `${year}-Q${periodNumber}`,
      frequency: isMonthly ? "monthly" : "quarterly",
      year,
      periodNumber,
      gridCases,
      declarantName: clientName,
    };

    downloadVatReturnFile(data);
    toast({ title: "Fichier Intervat téléchargé" });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Export Intervat — {title || "Déclaration TVA"}</DialogTitle>
          <DialogDescription>
            Remplissez les cases de la grille TVA, puis exportez le fichier .vat pour soumission via Intervat.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="text-sm text-muted-foreground">
            Client : <span className="font-medium text-foreground">{clientName || "—"}</span>
            {" · TVA : "}
            <span className="font-mono text-foreground">{clientVatNumber || "—"}</span>
          </div>

          <div className="grid gap-2">
            {DEFAULT_CASES.map((c) => (
              <div key={c.caseNumber} className="grid grid-cols-12 gap-2 items-center">
                <span className="col-span-2 text-xs font-mono text-muted-foreground text-right">
                  [{c.caseNumber}]
                </span>
                <span className="col-span-7 text-xs truncate">{c.label}</span>
                <div className="col-span-3">
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    className="h-7 text-xs text-right"
                    placeholder="0.00"
                    value={gridValues[c.caseNumber] || ""}
                    onChange={(e) =>
                      setGridValues((prev) => ({
                        ...prev,
                        [c.caseNumber]: parseFloat(e.target.value) || 0,
                      }))
                    }
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-2 pt-2">
            <Button onClick={handleExport} className="gap-2">
              <Download className="h-4 w-4" /> Exporter .vat
            </Button>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Annuler
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
