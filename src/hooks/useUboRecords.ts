import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useUboRecords(clientId: string | undefined) {
  return useQuery({
    queryKey: ["ubo_records", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("ubo_records")
        .select("*")
        .eq("client_id", clientId!)
        .order("ownership_percentage", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!clientId,
  });
}

export function useAddUboRecord() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (record: {
      clientId: string;
      fullName: string;
      nationality?: string;
      ownershipPercentage?: number;
      dateOfBirth?: string;
      notes?: string;
    }) => {
      const { error } = await supabase.from("ubo_records").insert({
        client_id: record.clientId,
        created_by: user!.id,
        full_name: record.fullName,
        nationality: record.nationality || null,
        ownership_percentage: record.ownershipPercentage || null,
        date_of_birth: record.dateOfBirth || null,
        notes: record.notes || null,
      });
      if (error) throw error;
    },
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ["ubo_records", vars.clientId] }),
  });
}

export function useDeleteUboRecord() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, clientId }: { id: string; clientId: string }) => {
      const { error } = await supabase.from("ubo_records").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ["ubo_records", vars.clientId] }),
  });
}
