import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { primaryRole } from "@/lib/roles";

export function useUserRole() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["user_role", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("user_roles")
        .select("role")
        .eq("user_id", user!.id);
      if (error) throw error;
      const appRole = primaryRole((data ?? []).map((r) => r.role as string));
      if (appRole === "admin") return "admin";
      // Inside a firm, the firm role decides (e.g. collaborator).
      const { data: m } = await supabase.from("firm_members").select("role").eq("user_id", user!.id).eq("status", "active").limit(1);
      return (m?.[0]?.role as string) ?? appRole;
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });
}
