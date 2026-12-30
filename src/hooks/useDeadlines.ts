import { keepPreviousData, useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Tables, TablesInsert } from "@/integrations/supabase/types";
import { fetchAll } from "../../supabase/functions/_shared/fetchAll";

export type Deadline = Tables<"deadlines">;

export function useDeadlines() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["deadlines"],
    queryFn: () => fetchAll((from, to) => supabase
      .from("deadlines")
      .select("*, clients(company_name, status, email, vat_number, preferred_language), obligation_types(name)")
      .order("due_date").order("id").range(from, to)),
    enabled: !!user,
  });
}

/** Everything still to do up to `until`, overdue included. */
export function useOpenDeadlines(until: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["deadlines", "open", until],
    queryFn: () => fetchAll((from, to) => supabase
      .from("deadlines")
      .select("id, title, due_date, status, completed_at, client_id, assigned_to, created_by, clients(company_name, status)")
      .not("status", "in", "(completed,filed)").lte("due_date", until)
      .order("due_date").order("id").range(from, to)),
    enabled: !!user,
    placeholderData: keepPreviousData,
  });
}

/** Time booked per deadline. The key starts with "time_entries", so every saved entry refreshes it. */
export function useDeadlineMinutes(ids: string[]) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["time_entries", "deadline_minutes", ids],
    queryFn: async () => {
      const { data, error } = await supabase.rpc("deadline_minutes", { _ids: ids });
      if (error) throw error;
      return new Map(data.map((row) => [row.deadline_id, Number(row.minutes)]));
    },
    enabled: !!user && ids.length > 0,
    placeholderData: keepPreviousData,
  });
}

/** Many at once. A row with an existing `occurrence_key` is skipped, so running it twice creates nothing extra. */
export function useCreateDeadlines() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (deadlines: Omit<TablesInsert<"deadlines">, "created_by">[]) => {
      for (let i = 0; i < deadlines.length; i += 500) {
        const { error } = await supabase.from("deadlines")
          .upsert(deadlines.slice(i, i + 500).map((d) => ({ ...d, created_by: user!.id })), { onConflict: "occurrence_key", ignoreDuplicates: true });
        if (error) throw error;
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["deadlines"] }),
  });
}

export function useCreateDeadline() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (deadline: Omit<TablesInsert<"deadlines">, "created_by">) => {
      const { data, error } = await supabase
        .from("deadlines")
        .insert({ ...deadline, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["deadlines"] }),
  });
}

export function useUpdateDeadline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & Partial<TablesInsert<"deadlines">>) => {
      const { data, error } = await supabase
        .from("deadlines")
        .update(updates)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["deadlines"] }),
  });
}

export function useDeleteDeadline() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("deadlines").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["deadlines"] }),
  });
}
