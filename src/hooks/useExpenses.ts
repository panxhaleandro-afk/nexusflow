import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface Expense {
  id: string;
  created_by: string;
  client_id: string | null;
  category: string;
  description: string | null;
  amount: number;
  vat_amount: number | null;
  expense_date: string;
  document_path: string | null;
  document_name: string | null;
  rebillable: boolean;
  markup_percent: number;
  invoiced: boolean;
  invoice_id: string | null;
  created_at: string;
  updated_at: string;
}

export function useExpenses() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["expenses"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .order("expense_date", { ascending: false });
      if (error) throw error;
      return data as Expense[];
    },
    enabled: !!user,
  });
}

export function useCreateExpense() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (expense: {
      category: string;
      description?: string;
      amount: number;
      vat_amount?: number;
      expense_date: string;
      client_id?: string;
      document_path?: string;
      document_name?: string;
      rebillable?: boolean;
      markup_percent?: number;
    }) => {
      const { data, error } = await supabase
        .from("expenses")
        .insert({ ...expense, created_by: user!.id } as any)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["expenses"] }),
  });
}

export function useDeleteExpense() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["expenses"] }),
  });
}
