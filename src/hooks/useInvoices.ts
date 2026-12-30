import { useQuery, useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Tables } from "@/integrations/supabase/types";

/** Everything that changes when an invoice is created, cancelled or deleted (the database frees its sources). */
const BILLING_KEYS = ["invoices", "time_entries", "expenses", "client_flat_fees", "client-flat-fees", "advance_deductions", "closing_inputs"];
const refreshBilling = (qc: QueryClient) => BILLING_KEYS.forEach((key) => qc.invalidateQueries({ queryKey: [key] }));

export function useInvoices() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["invoices"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("*, clients(company_name, peppol_capable, peppol_participant_id)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useInvoice(id?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["invoices", id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("invoices")
        .select("*, clients(company_name, vat_number, address, postal_code, city, country), invoice_lines!invoice_lines_invoice_id_fkey(*)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!id,
  });
}

export interface NewInvoice {
  client_id: string;
  issue_date?: string;
  due_date?: string;
  notes?: string;
  invoice_kind?: "standard" | "advance";
  /** Shown to the user before saving; the database computes the stored totals from the lines. */
  subtotal: number;
  vat_amount: number;
  total: number;
  lines: { time_entry_id?: string; expense_id?: string; description: string; quantity: number; unit_price: number; vat_rate?: number; line_total: number; is_advance_deduction?: boolean; advance_origin_id?: string }[];
  time_entry_ids?: string[];
  expense_ids?: string[];
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async ({ lines, time_entry_ids, expense_ids, subtotal: _s, vat_amount: _v, total: _t, ...invoice }: NewInvoice) => {
      // One transaction: number, lines, totals and billed sources are saved together or not at all.
      const { data, error } = await supabase.rpc("create_invoice", {
        _invoice: invoice, _lines: lines, _time_ids: time_entry_ids ?? [], _expense_ids: expense_ids ?? [],
      });
      if (error) throw error;
      return data as unknown as Tables<"invoices">;
    },
    onSuccess: (inv) => {
      refreshBilling(qc);
      if (user) {
        supabase.from("audit_log").insert({
          user_id: user.id, action: "create_invoice", table_name: "invoices",
          record_id: inv.id, details: { invoice_number: inv.invoice_number },
        }).then(() => {});
      }
    },
  });
}

export function useUpdateInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; [key: string]: any }) => {
      const { data, error } = await supabase
        .from("invoices")
        .update(updates as any)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => refreshBilling(qc),
  });
}

export function useDeleteInvoice() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("invoices").delete().eq("id", id).select("invoice_number, total, client_id").maybeSingle();
      if (error) throw error;
      // Row security answers "nothing deleted" without an error.
      if (!data) throw new Error("Facture introuvable ou non modifiable avec ce compte.");
      if (user) {
        supabase.from("audit_log").insert({
          user_id: user.id, action: "delete_invoice", table_name: "invoices", record_id: id, details: data,
        }).then(() => {});
      }
    },
    onSuccess: () => refreshBilling(qc),
  });
}
