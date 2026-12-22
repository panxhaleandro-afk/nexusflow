import { useState } from "react";
import { Send, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { usePeppolSend } from "@/hooks/usePeppolSend";
import { useToast } from "@/hooks/use-toast";
import { useZeroVatReason, ZeroVatReasonField } from "@/components/ZeroVatReason";

interface Props {
  invoiceId: string;
  invoiceNumber: string;
  invoiceStatus: string;
  einvoiceStatus: string | null;
  clientName: string;
  clientPeppolCapable: boolean | null;
  clientParticipantId: string | null;
}

export function PeppolSendButton({
  invoiceId,
  invoiceNumber,
  invoiceStatus,
  einvoiceStatus,
  clientName,
  clientPeppolCapable,
  clientParticipantId,
}: Props) {
  const [open, setOpen] = useState(false);
  const send = usePeppolSend();
  const zeroVat = useZeroVatReason(open ? invoiceId : null);
  const { toast } = useToast();

  const confirm = async () => {
    try {
      await zeroVat.save();
    } catch (e) {
      toast({ title: "Motif non enregistré", description: (e as Error).message, variant: "destructive" });
      return;
    }
    send.mutate(invoiceId, { onSuccess: () => setOpen(false) });
  };

  let disabledReason: string | null = null;
  if (invoiceStatus === "draft") disabledReason = "Finalisez la facture avant de l'envoyer";
  else if (!clientPeppolCapable || !clientParticipantId)
    disabledReason = "Lancez d'abord la vérification PEPPOL sur la fiche client";
  else if (einvoiceStatus === "delivered") disabledReason = "Déjà livré via PEPPOL";

  const button = (
    <Button
      variant="ghost"
      size="icon"
      className="text-muted-foreground hover:text-primary"
      disabled={!!disabledReason || send.isPending}
      title="Envoyer via PEPPOL"
    >
      {send.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
    </Button>
  );

  if (disabledReason) {
    return (
      <TooltipProvider>
        <Tooltip>
          <TooltipTrigger asChild>
            <span className="inline-flex">{button}</span>
          </TooltipTrigger>
          <TooltipContent>{disabledReason}</TooltipContent>
        </Tooltip>
      </TooltipProvider>
    );
  }

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{button}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Envoyer {invoiceNumber} via PEPPOL ?</AlertDialogTitle>
          <AlertDialogDescription className="space-y-2">
            <span className="block">
              Destinataire : <strong>{clientName}</strong>
              <br />
              Participant : <code className="text-xs">{clientParticipantId}</code>
            </span>
            <span className="flex gap-2">
              <Badge variant="secondary">Mode test</Badge>
              <Badge variant="outline">UBL 2.1 / BIS 3.0</Badge>
            </span>
          </AlertDialogDescription>
        </AlertDialogHeader>
        {zeroVat.needed && <ZeroVatReasonField value={zeroVat.reason} onChange={zeroVat.setReason} />}
        {zeroVat.error && <p className="text-sm text-destructive">Facture illisible : {zeroVat.error.message}</p>}
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction
            disabled={!zeroVat.ready || send.isPending}
            onClick={(e) => {
              e.preventDefault();
              void confirm();
            }}
          >
            Envoyer
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
