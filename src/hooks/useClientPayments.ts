import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface ClientPaymentRow {
  id: string;
  created_by: string;
  client_id: string;
  invoice_id: string | null;
  amount: number;
  payment_date: string;
  payment_method: string;
  reference: string | null;
  notes: string | null;
  created_at: string;
  clients?: { company_name: string } | null;
  invoices?: { invoice_number: string; invoice_kind: string } | null;
}

export function useClientPayments(clientId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["client_payments", clientId ?? "all"],
    queryFn: async () => {
      let query = supabase
        .from("client_payments")
        .select("*, clients(company_name), invoices(invoice_number, invoice_kind)")
        .order("payment_date", { ascending: false })
        .order("created_at", { ascending: false });
      if (clientId) query = query.eq("client_id", clientId);
      const { data, error } = await query;
      if (error) throw error;
      return (data ?? []) as ClientPaymentRow[];
    },
    enabled: !!user,
  });
}

export function useCreateClientPayment() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (input: {
      client_id: string;
      invoice_id?: string | null;
      amount: number;
      payment_date: string;
      payment_method: string;
      reference?: string | null;
      notes?: string | null;
    }) => {
      if (!Number.isFinite(input.amount) || input.amount <= 0) {
        throw new Error("Le montant doit être strictement positif.");
      }
      const { data, error } = await supabase
        .from("client_payments")
        .insert({
          created_by: user!.id,
          client_id: input.client_id,
          invoice_id: input.invoice_id || null,
          amount: Math.round(input.amount * 100) / 100,
          payment_date: input.payment_date,
          payment_method: input.payment_method,
          reference: input.reference?.trim() || null,
          notes: input.notes?.trim() || null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["client_payments"] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
    },
  });
}

export function useDeleteClientPayment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("client_payments").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["client_payments"] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
    },
  });
}