import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useContactPersons(clientId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["contact_persons", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("contact_persons")
        .select("*")
        .eq("client_id", clientId!)
        .order("is_primary", { ascending: false })
        .order("full_name");
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!clientId,
  });
}

export function useCreateContactPerson() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (cp: {
      client_id: string;
      full_name: string;
      email?: string;
      phone?: string;
      role?: string;
      is_primary?: boolean;
      notes?: string;
      id_document_path?: string;
    }) => {
      const { data, error } = await supabase
        .from("contact_persons")
        .insert({ ...cp, created_by: user!.id } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, v) => qc.invalidateQueries({ queryKey: ["contact_persons", v.client_id] }),
  });
}

export function useUpdateContactPerson() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; client_id: string; [key: string]: any }) => {
      const { data, error } = await supabase
        .from("contact_persons")
        .update(updates as any)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, v) => qc.invalidateQueries({ queryKey: ["contact_persons", v.client_id] }),
  });
}

export function useDeleteContactPerson() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, client_id }: { id: string; client_id: string }) => {
      const { error } = await supabase.from("contact_persons").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, v) => qc.invalidateQueries({ queryKey: ["contact_persons", v.client_id] }),
  });
}

export function getIdDocumentUrl(path: string) {
  const { data } = supabase.storage.from("client-documents").getPublicUrl(path);
  return data.publicUrl;
}

export async function getIdDocumentSignedUrl(path: string) {
  const { data, error } = await supabase.storage
    .from("client-documents")
    .createSignedUrl(path, 3600);
  if (error) throw error;
  return data.signedUrl;
}
