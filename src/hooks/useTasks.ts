import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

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

export function useTaskCounts(deadlineIds: string[]) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["task_counts", deadlineIds],
    queryFn: async () => {
      if (deadlineIds.length === 0) return {};
      const { data, error } = await supabase
        .from("tasks")
        .select("deadline_id, status")
        .in("deadline_id", deadlineIds);
      if (error) throw error;
      const counts: Record<string, { total: number; done: number }> = {};
      for (const t of data) {
        if (!t.deadline_id) continue;
        if (!counts[t.deadline_id]) counts[t.deadline_id] = { total: 0, done: 0 };
        counts[t.deadline_id].total++;
        if (t.status === "done") counts[t.deadline_id].done++;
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
    mutationFn: async (task: { deadline_id: string; title: string; client_id?: string; description?: string; due_date?: string }) => {
      const { data, error } = await supabase
        .from("tasks")
        .insert({ ...task, created_by: user!.id } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ["tasks", v.deadline_id] });
      qc.invalidateQueries({ queryKey: ["task_counts"] });
    },
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; deadline_id: string; [key: string]: any }) => {
      const { data, error } = await supabase
        .from("tasks")
        .update(updates as any)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ["tasks", v.deadline_id] });
      qc.invalidateQueries({ queryKey: ["task_counts"] });
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, deadline_id }: { id: string; deadline_id: string }) => {
      const { error } = await supabase.from("tasks").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: (_, v) => {
      qc.invalidateQueries({ queryKey: ["tasks", v.deadline_id] });
      qc.invalidateQueries({ queryKey: ["task_counts"] });
    },
  });
}
