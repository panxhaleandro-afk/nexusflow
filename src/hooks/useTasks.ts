import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { TablesInsert, TablesUpdate } from "@/integrations/supabase/types";
import { fetchAll } from "../../supabase/functions/_shared/fetchAll";

export function useTasks(deadlineId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["tasks", deadlineId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("deadline_id", deadlineId!)
        .order("sort_order")
        .order("created_at");
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!deadlineId,
  });
}

/** Every task still to do that the user may see, with or without a deadline. */
export function useOpenTasks() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["tasks", "open"],
    queryFn: () => fetchAll((from, to) => supabase
      .from("tasks")
      .select("id, title, due_date, status, client_id, assigned_to, created_by, deadline_id, clients!tasks_client_id_fkey(company_name), deadlines!tasks_deadline_id_fkey(title, due_date)")
      .neq("status", "done").order("id").range(from, to)),
    enabled: !!user,
  });
}

export function useTaskCounts(deadlineIds: string[]) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["tasks", "counts", deadlineIds],
    queryFn: async () => {
      const counts: Record<string, { total: number; done: number }> = {};
      // The IDs travel in the address, which has a length limit.
      for (let i = 0; i < deadlineIds.length; i += 100) {
        const { data, error } = await supabase.from("tasks").select("deadline_id, status").in("deadline_id", deadlineIds.slice(i, i + 100));
        if (error) throw error;
        for (const t of data) {
          const count = (counts[t.deadline_id!] ??= { total: 0, done: 0 });
          count.total++;
          if (t.status === "done") count.done++;
        }
      }
      return counts;
    },
    enabled: !!user && deadlineIds.length > 0,
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (task: Omit<TablesInsert<"tasks">, "created_by">) => {
      const { error } = await supabase.from("tasks").insert({ ...task, created_by: user!.id });
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string } & TablesUpdate<"tasks">) => {
      // `select` makes a refused update an error: row rules only return zero rows.
      const { error } = await supabase.from("tasks").update(updates).eq("id", id).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tasks").delete().eq("id", id).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["tasks"] }),
  });
}
