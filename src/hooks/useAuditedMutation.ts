import { useMutation, UseMutationOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

interface AuditMeta {
  action: string;
  tableName?: string;
  getRecordId?: (result: any) => string;
  getDetails?: (vars: any) => Record<string, any>;
}

export function useAuditedMutation<TData = unknown, TError = Error, TVariables = void>(
  options: UseMutationOptions<TData, TError, TVariables> & { audit: AuditMeta }
) {
  const { user } = useAuth();
  const { audit, onSuccess, ...rest } = options;

  return useMutation({
    ...rest,
    onSuccess: async (data, variables, context) => {
      // Fire audit log (best-effort, don't block)
      if (user) {
        supabase.from("audit_log").insert({
          user_id: user.id,
          action: audit.action,
          table_name: audit.tableName || null,
          record_id: audit.getRecordId?.(data) || null,
          details: audit.getDetails?.(variables) || null,
        }).then(() => {});
      }
      onSuccess?.(data, variables, context);
    },
  });
}
