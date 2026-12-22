import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useDocuments(clientId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["documents", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("*")
        .eq("client_id", clientId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!clientId,
  });
}

export function useCreateDocument() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (doc: { client_id: string; file_path: string; file_name: string; document_type?: string; deadline_id?: string; tags?: string[]; notes?: string }) => {
      const { data, error } = await supabase
        .from("documents")
        .insert({ ...doc, created_by: user!.id } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, v) => qc.invalidateQueries({ queryKey: ["documents", v.client_id] }),
  });
}

export function useDeleteDocument() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, client_id, file_path }: { id: string; client_id: string; file_path: string }) => {
      // The row first: without the right to remove it, nothing is touched.
      const { data, error } = await supabase.from("documents").delete().eq("id", id).select("id");
      if (error) throw error;
      if (!data.length) throw new Error("Seul l'auteur peut supprimer ce document");
      await supabase.storage.from("client-documents").remove([file_path]);
    },
    onSuccess: (_, v) => qc.invalidateQueries({ queryKey: ["documents", v.client_id] }),
  });
}
