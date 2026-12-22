import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { functionErrorMessage } from "@/lib/functionError";

export function usePeppolSend() {
  const qc = useQueryClient();
  const { toast } = useToast();

  return useMutation({
    mutationFn: async (invoiceId: string) => {
      const { data, error } = await supabase.functions.invoke("peppol-send-invoice", {
        body: { invoice_id: invoiceId },
      });
      if (error) throw new Error(await functionErrorMessage(error));
      if (data && data.ok === false) throw new Error(data.error || "Échec de l'envoi");
      return data;
    },
    onSuccess: (data) => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["peppol_transmissions"] });
      toast({
        title: "Facture envoyée via PEPPOL",
        description: `Message ID : ${data.message_id} (tentative #${data.attempt_number})`,
      });
    },
    onError: (err: any) => {
      toast({
        title: "Échec PEPPOL",
        description: err.message,
        variant: "destructive",
      });
    },
  });
}

export function usePeppolTransmissions(invoiceId: string | null) {
  return useQuery({
    queryKey: ["peppol_transmissions", invoiceId],
    enabled: !!invoiceId,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("peppol_transmissions" as any)
        .select("*")
        .eq("invoice_id", invoiceId!)
        .order("attempt_number", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
  });
}
