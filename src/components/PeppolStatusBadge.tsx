import { Badge } from "@/components/ui/badge";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Radio, AlertTriangle, HelpCircle, X } from "lucide-react";

type Props = {
  capable: boolean | null | undefined;
  participantId?: string | null;
  documentTypes?: string[] | null;
  lookupAt?: string | null;
  error?: string | null;
  compact?: boolean;
};

function labelForDocType(id: string): string {
  const s = id.toLowerCase();
  if (s.includes("invoice-2") && s.includes("billing:3")) return "BIS Billing 3.0 — Invoice";
  if (s.includes("creditnote-2") && s.includes("billing:3")) return "BIS Billing 3.0 — Credit Note";
  if (s.includes("order-2")) return "Order";
  if (s.includes("despatchadvice-2")) return "Despatch Advice";
  if (s.includes("catalogue-2")) return "Catalogue";
  if (s.includes("orderresponse-2")) return "Order Response";
  if (s.includes("applicationresponse-2")) return "Application Response";
  return id.split("##")[0].split("::").pop() || id;
}

export default function PeppolStatusBadge({
  capable,
  participantId,
  documentTypes,
  lookupAt,
  error,
  compact,
}: Props) {
  // Never checked, or the check itself failed
  if (capable === null || capable === undefined) {
    return (
      <Badge variant="outline" className="gap-1 text-xs" title={error ?? undefined}>
        <HelpCircle className="h-3 w-3" />
        {compact ? "PEPPOL ?" : error ? "PEPPOL : vérification impossible" : "PEPPOL : non vérifié"}
      </Badge>
    );
  }

  const date = lookupAt ? new Date(lookupAt).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" }) : null;

  if (capable) {
    const types = documentTypes ?? [];
    return (
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
            <Badge className="gap-1 text-xs bg-emerald-600 hover:bg-emerald-700 text-white border-transparent">
              <Radio className="h-3 w-3" />
              {compact ? "PEPPOL ✓" : "PEPPOL : capable"}
            </Badge>
          </TooltipTrigger>
          <TooltipContent className="max-w-xs">
            <div className="space-y-1.5 text-xs">
              {participantId && <div className="font-mono opacity-80">{participantId}</div>}
              {types.length > 0 && (
                <div>
                  <div className="font-medium mb-1">Documents supportés :</div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    {types.map((t) => (
                      <li key={t}>{labelForDocType(t)}</li>
                    ))}
                  </ul>
                </div>
              )}
              {date && <div className="opacity-70 pt-1 border-t border-border/50">{error ? `Dernière vérification échouée le ${date} : ${error}` : `Vérifié le ${date}`}</div>}
            </div>
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  // Not capable — distinguish error vs simply absent
  const hasError = !!error;
  return (
    <TooltipProvider delayDuration={150}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Badge
            variant={hasError ? "destructive" : "secondary"}
            className="gap-1 text-xs"
          >
            {hasError ? <AlertTriangle className="h-3 w-3" /> : <X className="h-3 w-3" />}
            {compact ? (hasError ? "PEPPOL !" : "PEPPOL ✗") : hasError ? "PEPPOL : erreur" : "Non sur PEPPOL"}
          </Badge>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          <div className="space-y-1 text-xs">
            {hasError ? <div>{error}</div> : <div>Ce client n'est pas enregistré sur le réseau PEPPOL.</div>}
            {date && <div className="opacity-70 pt-1 border-t border-border/50">Vérifié le {date}</div>}
          </div>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
