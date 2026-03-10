import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useCreditNotes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["credit_notes"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_notes")
        .select("*, invoices(invoice_number, clients(company_name, vat_number, address, postal_code, city)), credit_note_lines(*)")
        .order("issue_date", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useCreditNotesByInvoice(invoiceId?: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["credit_notes", "invoice", invoiceId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("credit_notes")
        .select("*")
        .eq("invoice_id", invoiceId!);
      if (error) throw error;
      return data;
    },
    enabled: !!user && !!invoiceId,
  });
}

export function useNextCreditNoteNumber() {
  const { user } = useAuth();
  return async () => {
    const { data, error } = await supabase.rpc("next_credit_note_number", { _user_id: user!.id });
    if (error) throw error;
    return data as string;
  };
}

export function useCreateCreditNote() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (creditNote: {
      invoice_id: string;
      credit_note_number: string;
      issue_date?: string;
      reason?: string;
      subtotal: number;
      vat_amount: number;
      total: number;
      lines: { description: string; quantity: number; unit_price: number; vat_rate: number; line_total: number }[];
    }) => {
      const { lines, ...cnData } = creditNote;

      const attemptInsert = async (cnNumber: string) => {
        const { data: cn, error } = await supabase
          .from("credit_notes")
          .insert({ ...cnData, credit_note_number: cnNumber, created_by: user!.id } as any)
          .select()
          .single();
        return { cn, error };
      };

      let { cn, error } = await attemptInsert(creditNote.credit_note_number);

      // Retry once on unique constraint violation
      if (error && error.code === "23505" && error.message?.includes("credit_note_number")) {
        const { data: newNum, error: rpcErr } = await supabase.rpc("next_credit_note_number", { _user_id: user!.id });
        if (rpcErr) throw rpcErr;
        const result = await attemptInsert(newNum as string);
        cn = result.cn;
        error = result.error;
      }

      if (error) throw error;

      if (lines.length > 0) {
        const { error: lineErr } = await supabase
          .from("credit_note_lines")
          .insert(lines.map((l) => ({ ...l, credit_note_id: (cn as any).id })) as any);
        if (lineErr) throw lineErr;
      }

      return cn;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["credit_notes"] });
      qc.invalidateQueries({ queryKey: ["invoices"] });
    },
  });
}
