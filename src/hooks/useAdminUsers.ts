import { primaryRole } from "@/lib/roles";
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

      const byUser = new Map<string, string[]>();
      roles?.forEach((r: any) => byUser.set(r.user_id, [...(byUser.get(r.user_id) ?? []), r.role]));
      const roleMap = new Map([...byUser].map(([id, rs]) => [id, primaryRole(rs)]));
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
