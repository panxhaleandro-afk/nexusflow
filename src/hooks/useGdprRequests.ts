import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useGdprRequests(clientId: string | undefined) {
  return useQuery({
    queryKey: ["gdpr_data_requests", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("gdpr_data_requests")
        .select("*")
        .eq("client_id", clientId!)
        .order("request_date", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!clientId,
  });
}

export function useAddGdprRequest() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (request: {
      clientId: string;
      requestType: string;
      notes?: string;
    }) => {
      const { error } = await supabase.from("gdpr_data_requests").insert({
        client_id: request.clientId,
        created_by: user!.id,
        request_type: request.requestType,
        notes: request.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ["gdpr_data_requests", vars.clientId] }),
  });
}

export function useUpdateGdprRequest() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, clientId, status, notes }: { id: string; clientId: string; status: string; notes?: string }) => {
      const updates: Record<string, any> = { status };
      if (status === "completed") updates.completion_date = new Date().toISOString().split("T")[0];
      if (notes !== undefined) updates.notes = notes;
      const { error } = await supabase.from("gdpr_data_requests").update(updates as any).eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ["gdpr_data_requests", vars.clientId] }),
  });
}
