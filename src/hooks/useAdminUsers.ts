import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function useAdminUsers() {
  return useQuery({
    queryKey: ["admin_users"],
    queryFn: async () => {
      const { data: users, error } = await supabase.rpc("list_users");
      if (error) throw error;

      // Fetch all roles
      const { data: roles, error: rolesErr } = await supabase
        .from("user_roles")
        .select("user_id, role");
      if (rolesErr) throw rolesErr;

      const roleMap = new Map(roles?.map((r: any) => [r.user_id, r.role]));
      return (users as any[]).map((u) => ({
        ...u,
        role: (roleMap.get(u.id) as string) ?? "user",
      }));
    },
  });
}

export function useAssignRole() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, role }: { userId: string; role: string }) => {
      const { error } = await supabase.rpc("assign_role", {
        _target: userId,
        _role: role as any,
      });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["admin_users"] }),
  });
}
