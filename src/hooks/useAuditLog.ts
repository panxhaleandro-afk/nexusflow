import { useQuery, useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useAuditLog(limit = 50) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["audit_log", limit],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("audit_log")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useLogAuditEntry() {
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (entry: {
      action: string;
      tableName?: string;
      recordId?: string;
      details?: Record<string, any>;
    }) => {
      const { error } = await supabase.from("audit_log").insert({
        user_id: user!.id,
        action: entry.action,
        table_name: entry.tableName || null,
        record_id: entry.recordId || null,
        details: entry.details || null,
      });
      if (error) throw error;
    },
  });
}
