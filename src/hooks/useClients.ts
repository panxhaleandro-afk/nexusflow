import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tables, TablesInsert } from "@/integrations/supabase/types";

export type Client = Tables<"clients">;

export function useClients() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["clients"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clients")
        .select("*")
        .order("company_name");
      if (error) throw error;
      return data as Client[];
    },
    enabled: !!user,
  });
}

export function useClient(id: string | undefined) {
  return useQuery({
    queryKey: ["clients", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clients")
        .select("*")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data as Client;
    },
    enabled: !!id,
  });
}

export function useLinkedClient(linkedId: string | undefined | null) {
  return useQuery({
    queryKey: ["clients", linkedId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("clients")
        .select("*")
        .eq("id", linkedId!)
        .single();
      if (error) throw error;
      return data as Client;
    },
    enabled: !!linkedId,
  });
}

export function useClientMandates(clientId: string | undefined) {
  return useQuery({
    queryKey: ["client_mandates", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_mandates")
        .select("*")
        .eq("client_id", clientId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!clientId,
  });
}

export function useClientMandatesMultiple(clientIds: string[]) {
  return useQuery({
    queryKey: ["client_mandates", ...clientIds],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_mandates")
        .select("*")
        .in("client_id", clientIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: clientIds.length > 0,
  });
}

export function useClientCompliance(clientId: string | undefined) {
  return useQuery({
    queryKey: ["client_compliance", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_compliance")
        .select("*")
        .eq("client_id", clientId!)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    enabled: !!clientId,
  });
}

export function useClientNotes(clientId: string | undefined) {
  return useQuery({
    queryKey: ["client_notes", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_notes")
        .select("*")
        .eq("client_id", clientId!)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!clientId,
  });
}

export function useClientNotesMultiple(clientIds: string[]) {
  return useQuery({
    queryKey: ["client_notes", ...clientIds],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_notes")
        .select("*")
        .in("client_id", clientIds)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: clientIds.length > 0,
  });
}

export function useCreateClient() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (client: Omit<TablesInsert<"clients">, "created_by"> & { _skipLimitCheck?: boolean }) => {
      const { _skipLimitCheck, ...clientData } = client;
      
      if (!_skipLimitCheck) {
        // Check client count for freemium limit
        const { data: sub } = await supabase
          .from("subscriptions" as any)
          .select("plan, trial_ends_at")
          .eq("user_id", user!.id)
          .maybeSingle();
        
        const subData = sub as any;
        const isTrialExpired = subData?.trial_ends_at && new Date(subData.trial_ends_at) < new Date();
        const effectivePlan = subData?.plan === "pro" && isTrialExpired ? "freemium" : (subData?.plan ?? "freemium");
        
        if (effectivePlan === "freemium") {
          const { count } = await supabase
            .from("clients")
            .select("id", { count: "exact", head: true });
          if ((count ?? 0) >= 2) {
            throw new Error("FREEMIUM_LIMIT");
          }
        }
      }
      
      const { data, error } = await supabase
        .from("clients")
        .insert({ ...clientData, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      if (user) {
        supabase.from("audit_log").insert({
          user_id: user.id, action: "create_client", table_name: "clients",
          record_id: data.id, details: { company_name: data.company_name },
        }).then(() => {});
      }
    },
  });
}

export function useUpdateClient() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Partial<TablesInsert<"clients">>) => {
      const { data, error } = await supabase
        .from("clients")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["clients", data.id] });
      queryClient.invalidateQueries({ queryKey: ["time_entries"] });
      if (user) {
        supabase.from("audit_log").insert({
          user_id: user.id, action: "update_client", table_name: "clients",
          record_id: data.id, details: { company_name: data.company_name },
        }).then(() => {});
      }
    },
  });
}

export function useDeleteClient() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("clients").delete().eq("id", id);
      if (error) throw error;
      return id;
    },
    onSuccess: (id) => {
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      if (user) {
        supabase.from("audit_log").insert({
          user_id: user.id, action: "delete_client", table_name: "clients", record_id: id,
        }).then(() => {});
      }
    },
  });
}

export function useAddNote() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ clientId, content }: { clientId: string; content: string }) => {
      const { error } = await supabase
        .from("client_notes")
        .insert({ client_id: clientId, content, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["client_notes"] });
    },
  });
}

export function useAddMandate() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (mandate: Omit<TablesInsert<"client_mandates">, "created_by">) => {
      const { error } = await supabase
        .from("client_mandates")
        .insert({ ...mandate, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["client_mandates"] });
    },
  });
}

export function useUpsertCompliance() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (compliance: Omit<TablesInsert<"client_compliance">, "created_by">) => {
      const { error } = await supabase
        .from("client_compliance")
        .upsert({ ...compliance, created_by: user!.id }, { onConflict: "client_id" });
      if (error) throw error;
    },
    onSuccess: (_, vars) => queryClient.invalidateQueries({ queryKey: ["client_compliance", vars.client_id] }),
  });
}
