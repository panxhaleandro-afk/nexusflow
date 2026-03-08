import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useKycDocuments(clientId: string | undefined) {
  return useQuery({
    queryKey: ["kyc_documents", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("kyc_documents")
        .select("*")
        .eq("client_id", clientId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!clientId,
  });
}

export function useAddKycDocument() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({
      clientId,
      documentType,
      reference,
      expiryDate,
      notes,
      file,
    }: {
      clientId: string;
      documentType: string;
      reference?: string;
      expiryDate?: string;
      notes?: string;
      file?: File;
    }) => {
      let filePath: string | undefined;
      if (file) {
        const ext = file.name.split(".").pop();
        const path = `${user!.id}/${clientId}/${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("kyc-documents")
          .upload(path, file);
        if (uploadError) throw uploadError;
        filePath = path;
      }
      const { error } = await supabase.from("kyc_documents").insert({
        client_id: clientId,
        created_by: user!.id,
        document_type: documentType,
        reference: reference || null,
        expiry_date: expiryDate || null,
        file_path: filePath || null,
        notes: notes || null,
      });
      if (error) throw error;
    },
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ["kyc_documents", vars.clientId] }),
  });
}

export function useDeleteKycDocument() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, clientId, filePath }: { id: string; clientId: string; filePath?: string | null }) => {
      if (filePath) {
        await supabase.storage.from("kyc-documents").remove([filePath]);
      }
      const { error } = await supabase.from("kyc_documents").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ["kyc_documents", vars.clientId] }),
  });
}
