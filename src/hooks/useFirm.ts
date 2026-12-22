import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { functionErrorMessage } from "@/lib/functionError";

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

/** Colleagues work can be assigned to, and whose work the caller manages. The database applies the same two lists. */
export function useFirmScope() {
  const { user } = useAuth();
  const { data: people } = useFirmPeople();
  const { data } = useQuery({
    queryKey: ["firm_people", "scope", user?.id],
    queryFn: async () => {
      const [peers, managed] = await Promise.all([supabase.rpc("firm_peer_user_ids"), supabase.rpc("firm_managed_user_ids")]);
      if (peers.error ?? managed.error) throw peers.error ?? managed.error;
      return { peers: peers.data as string[], managed: managed.data as string[] };
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });
  const nameOf = (id: string) => people?.get(id) ?? (id === user?.id ? "Moi" : "Collègue");
  return {
    nameOf,
    peers: (data?.peers ?? []).map((id) => ({ id, name: nameOf(id) })).sort((a, b) => a.name.localeCompare(b.name)),
    /** An assignee may update an item, but only its author or a firm manager can hand it over or delete it. */
    manages: (createdBy: string) => createdBy === user?.id || (data?.managed.includes(createdBy) ?? false),
  };
}

export function useFirmAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: Record<string, unknown>) => {
      const { data, error } = await supabase.functions.invoke("firm-invite", { body });
      if (error) throw new Error(await functionErrorMessage(error));
      return data;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["firm_members"] }); qc.invalidateQueries({ queryKey: ["firm_people"] }); },
  });
}

export interface FirmInvitation { id: string; firm_name: string | null; role: string; invited_by: string | null }

/** Invitations waiting for the signed-in user's own answer. */
export function useFirmInvitations() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["firm_invitations", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("my_firm_invitations" as never);
      if (error) throw error;
      return (data ?? []) as unknown as FirmInvitation[];
    },
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
  });
}

export function useRespondFirmInvitation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, accept }: { id: string; accept: boolean }) => {
      const { error } = await supabase.rpc("respond_firm_invitation" as never, { _id: id, _accept: accept } as never);
      if (error) throw new Error(error.message);
    },
    // Joining a firm changes what every screen may show.
    onSuccess: () => qc.invalidateQueries(),
  });
}
