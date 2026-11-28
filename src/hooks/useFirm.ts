import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useFirmMembers() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["firm_members"],
    queryFn: async () => {
      const { data, error } = await supabase.from("firm_members").select("id, email, role, status, user_id").neq("status", "removed").order("email");
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

/** Display names for every user whose data the caller can see. */
export function useFirmPeople() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["firm_people"],
    queryFn: async () => {
      const [{ data: members }, { data: profiles }] = await Promise.all([
        supabase.from("firm_members").select("user_id, email").eq("status", "active"),
        supabase.from("profiles").select("user_id, full_name"),
      ]);
      const map = new Map<string, string>();
      (members ?? []).forEach((m) => m.user_id && map.set(m.user_id, m.email));
      (profiles ?? []).forEach((p) => p.full_name && map.set(p.user_id, p.full_name));
      if (user) map.set(user.id, "Moi");
      return map;
    },
    enabled: !!user,
  });
}

export function useFirmAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const { data, error } = await supabase.functions.invoke("firm-invite", { body });
      if (error) {
        const ctx: any = (error as any).context;
        const msg = ctx?.json ? (await ctx.json().catch(() => null))?.error : null;
        throw new Error(typeof msg === "string" ? msg : error.message);
      }
      return data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["firm_members"] }); qc.invalidateQueries({ queryKey: ["firm_people"] }); },
  });
}
