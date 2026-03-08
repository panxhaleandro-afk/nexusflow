import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useClientAcceptance(clientId: string | undefined) {
  return useQuery({
    queryKey: ["client_acceptance", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_acceptance")
        .select("*")
        .eq("client_id", clientId!)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!clientId,
  });
}

export function useUpsertClientAcceptance() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (data: {
      clientId: string;
      status: string;
      conditions?: string;
      rejectionReason?: string;
    }) => {
      // Check if one already exists
      const { data: existing } = await supabase
        .from("client_acceptance")
        .select("id")
        .eq("client_id", data.clientId)
        .maybeSingle();

      if (existing) {
        const { error } = await supabase
          .from("client_acceptance")
          .update({
            status: data.status,
            reviewed_by: user!.id,
            review_date: new Date().toISOString().split("T")[0],
            conditions: data.conditions || null,
            rejection_reason: data.rejectionReason || null,
          })
          .eq("id", existing.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("client_acceptance").insert({
          client_id: data.clientId,
          created_by: user!.id,
          status: data.status,
          reviewed_by: user!.id,
          review_date: new Date().toISOString().split("T")[0],
          conditions: data.conditions || null,
          rejection_reason: data.rejectionReason || null,
        });
        if (error) throw error;
      }
    },
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ["client_acceptance", vars.clientId] }),
  });
}
