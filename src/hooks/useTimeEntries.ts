import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { TablesInsert } from "@/integrations/supabase/types";

export function useTimeEntries(dateRange?: { from: string; to: string }) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["time_entries", dateRange],
    queryFn: async () => {
      let query = supabase
        .from("time_entries")
        .select("*, clients(company_name), client_mandates(mandate_type)")
        .order("date", { ascending: false })
        .order("created_at", { ascending: false });

      if (dateRange) {
        query = query.gte("date", dateRange.from).lte("date", dateRange.to);
      }

      const { data, error } = await query;
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useCreateTimeEntry() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (entry: Omit<TablesInsert<"time_entries">, "created_by">) => {
      const { data, error } = await supabase
        .from("time_entries")
        .insert({ ...entry, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["time_entries"] }),
  });
}

export function useUpdateTimeEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Partial<TablesInsert<"time_entries">>) => {
      const { data, error } = await supabase
        .from("time_entries")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["time_entries"] }),
  });
}

export function useDeleteTimeEntry() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("time_entries").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["time_entries"] }),
  });
}

export function useMarkAsInvoiced() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from("time_entries")
        .update({ invoiced: true, invoiced_at: new Date().toISOString() } as any)
        .in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["time_entries"] }),
  });
}

export function useToggleInvoiced() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, invoiced }: { id: string; invoiced: boolean }) => {
      const { error } = await supabase
        .from("time_entries")
        .update({
          invoiced,
          invoiced_at: invoiced ? new Date().toISOString() : null,
        } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["time_entries"] }),
  });
}
