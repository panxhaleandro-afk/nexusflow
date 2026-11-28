import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useNextInvoiceNumber() {
  const { user } = useAuth();
  return async () => {
    const { data, error } = await supabase.rpc("next_invoice_number", { _user_id: user!.id });
    if (error) throw error;
    return data as string;
  };
}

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
        .select("*, clients(company_name, vat_number, address, postal_code, city), invoice_lines!invoice_lines_invoice_id_fkey(*)")
        .eq("id", id!)
        .single();
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!id,
  });
}

export function useCreateInvoice() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (invoice: {
      client_id: string;
      invoice_number: string;
      issue_date?: string;
      due_date?: string;
      subtotal: number;
      vat_amount: number;
      total: number;
      notes?: string;
      invoice_kind?: "standard" | "advance";
      lines: { time_entry_id?: string; expense_id?: string; description: string; quantity: number; unit_price: number; vat_rate?: number; line_total: number; is_advance_deduction?: boolean; advance_origin_id?: string }[];
      time_entry_ids?: string[];
      expense_ids?: string[];
    }) => {
      const { lines, time_entry_ids, expense_ids, ...invoiceData } = invoice;

      const attemptInsert = async (invoiceNumber: string) => {
        const { data: inv, error } = await supabase
          .from("invoices")
          .insert({ ...invoiceData, invoice_number: invoiceNumber, created_by: user!.id } as any)
          .select()
          .single();
        return { inv, error };
      };

      let { inv, error } = await attemptInsert(invoice.invoice_number);

      // Retry once on unique constraint violation (race condition safety net)
      if (error && error.code === "23505" && error.message?.includes("invoice_number")) {
        const { data: newNum, error: rpcErr } = await supabase.rpc("next_invoice_number", { _user_id: user!.id });
        if (rpcErr) throw rpcErr;
        const result = await attemptInsert(newNum as string);
        inv = result.inv;
        error = result.error;
      }

      if (error) throw error;

      if (lines.length > 0) {
        const { error: lineErr } = await supabase
          .from("invoice_lines")
          .insert(lines.map((l) => ({ ...l, invoice_id: (inv as any).id })) as any);
        if (lineErr) throw lineErr;
      }

      // Mark time entries as invoiced (use explicit list if provided, else from lines)
      const fromLines = lines.map((l) => l.time_entry_id).filter(Boolean) as string[];
      const timeEntryIds = Array.from(new Set([...(time_entry_ids ?? []), ...fromLines]));
      if (timeEntryIds.length > 0) {
        await supabase
          .from("time_entries")
          .update({ invoiced: true, invoiced_at: new Date().toISOString() } as any)
          .in("id", timeEntryIds);
      }

      if (expense_ids && expense_ids.length > 0) {
        await supabase
          .from("expenses")
          .update({ invoiced: true, invoice_id: (inv as any).id } as any)
          .in("id", expense_ids);
      }

      return inv;
    },
    onSuccess: (inv) => {
      qc.invalidateQueries({ queryKey: ["invoices"] });
      qc.invalidateQueries({ queryKey: ["expenses"] });
      qc.invalidateQueries({ queryKey: ["time_entries"] });
      if (user) {
        supabase.from("audit_log").insert({
          user_id: user.id, action: "create_invoice", table_name: "invoices",
          record_id: (inv as any).id, details: { invoice_number: (inv as any).invoice_number },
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
    onSuccess: () => qc.invalidateQueries({ queryKey: ["invoices"] }),
  });
}

export function useDeleteInvoice() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("invoices").delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["invoices"] }),
  });
}
