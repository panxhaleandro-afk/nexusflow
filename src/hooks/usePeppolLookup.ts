import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";

export type PeppolLookupResult = {
  capable: boolean;
  participant_id: string | null;
  smp_url: string | null;
  document_types: string[];
  document_type_labels: string[];
  error: string | null;
};

export function usePeppolLookup() {
  const qc = useQueryClient();
  const { toast } = useToast();
  return useMutation({
    mutationFn: async (clientId: string): Promise<PeppolLookupResult> => {
      const { data, error } = await supabase.functions.invoke("peppol-lookup", {
        body: { client_id: clientId },
      });
      if (error) throw new Error(error.message);
      if (data?.error && !("capable" in (data || {}))) throw new Error(data.error);
      return data as PeppolLookupResult;
    },
    onSuccess: (res, clientId) => {
      qc.invalidateQueries({ queryKey: ["client", clientId] });
      qc.invalidateQueries({ queryKey: ["clients"] });
      if (res.capable) {
        toast({
          title: "PEPPOL : capable",
          description: `${res.document_type_labels.length} type(s) de document supportés.`,
        });
      } else {
        toast({
          title: "PEPPOL : non détecté",
          description: res.error || "Ce client n'est pas enregistré sur le réseau PEPPOL.",
        });
      }
    },
    onError: (e: Error) => {
      toast({ title: "Échec du lookup PEPPOL", description: e.message, variant: "destructive" });
    },
  });
}
