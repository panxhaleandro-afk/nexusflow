import { useSubscription } from "@/hooks/useSubscription";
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
  const { clientLimit } = useSubscription();
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (client: Omit<TablesInsert<"clients">, "created_by"> & { _skipLimitCheck?: boolean }) => {
      const { _skipLimitCheck, ...clientData } = client;
      
      if (!user) throw new Error("Session requise");
      if (!_skipLimitCheck && Number.isFinite(clientLimit)) {
        const { count, error: countError } = await supabase.from("clients").select("id", { count: "exact", head: true }).eq("created_by", user.id);
        if (countError) throw countError;
        if ((count ?? 0) >= clientLimit) throw new Error(`Limite de ${clientLimit} clients atteinte. Choisissez une offre adaptée.`);
      }

      const { data, error } = await supabase
        .from("clients")
        .insert({ ...clientData, created_by: user.id })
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

/** Saves the plan of `planCompletion` in batches, and answers how many files really changed. */
export function useCompleteClients() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ typeIds, vatIds, changed, clientType, vatFrequency }: { typeIds: string[]; vatIds: string[]; changed: number; clientType: string; vatFrequency: string }) => {
      const saved = new Set<string>();
      const batches = (ids: string[]) => Array.from({ length: Math.ceil(ids.length / 100) }, (_, i) => ids.slice(i * 100, i * 100 + 100));
      try {
        for (const ids of batches(typeIds)) {
          const { data, error } = await supabase.from("clients").update({ client_type: clientType }).in("id", ids).select("id");
          if (error) throw error;
          data.forEach((c) => saved.add(c.id));
        }
        for (const ids of batches(vatIds)) {
          // A frequency filled in by someone else since the list was read stays as it is.
          const { data, error } = await supabase.from("clients").update({ vat_frequency: vatFrequency }).in("id", ids).is("vat_frequency", null).select("id");
          if (error) throw error;
          data.forEach((c) => saved.add(c.id));
        }
      } catch (e) {
        throw new Error(`${saved.size} fiches enregistrées sur ${changed}. ${(e as Error).message}.`);
      } finally {
        if (user && saved.size) {
          supabase.from("audit_log").insert({
            user_id: user.id, action: "complete_clients", table_name: "clients",
            details: { count: saved.size, client_type: clientType || null, vat_frequency: vatFrequency || null },
          }).then(() => {});
        }
      }
      return saved.size;
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["clients"] }),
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
