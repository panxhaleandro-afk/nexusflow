import { sourceDescription } from "../../supabase/functions/_shared/billingClient";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { TablesInsert } from "@/integrations/supabase/types";
import { timeAmounts } from "@/lib/timeAmounts";
import { fetchAll } from "../../supabase/functions/_shared/fetchAll";

export function useTimeEntries(dateRange?: { from: string; to: string }) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["time_entries", dateRange],
    queryFn: () => fetchAll((from, to) => {
      let query = supabase
        .from("time_entries")
        .select("*, clients(company_name), client_mandates(mandate_type)");
      if (dateRange) query = query.gte("date", dateRange.from).lte("date", dateRange.to);
      return query.order("date", { ascending: false }).order("created_at", { ascending: false }).order("id").range(from, to);
    }),
    enabled: !!user,
  });
}

/** The user's last rate for this client, or their last rate for any client. There is no default rate in the settings. */
export async function suggestedHourlyRate(userId: string, clientId: string) {
  const last = async (forClient?: string) => {
    let query = supabase.from("time_entries").select("hourly_rate").eq("created_by", userId).gt("hourly_rate", 0);
    if (forClient) query = query.eq("client_id", forClient);
    const { data, error } = await query.order("date", { ascending: false }).order("created_at", { ascending: false }).limit(1);
    if (error) throw error;
    return data[0]?.hourly_rate ?? null;
  };
  const client = clientId === "none" ? "" : clientId;
  return (client ? await last(client) : null) ?? await last();
}

export function useSuggestedHourlyRate(clientId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["time_entries", "suggested_rate", clientId],
    queryFn: () => suggestedHourlyRate(user!.id, clientId),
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

      // Sync any draft invoice lines linked to this time entry
      const { data: linkedLines, error: linkedLinesError } = await supabase
        .from("invoice_lines")
        .select("id, invoice_id, vat_rate, invoices!invoice_lines_invoice_id_fkey!inner(id, status, client_id)")
        .eq("time_entry_id", id);
      if (linkedLinesError) throw linkedLinesError;

      const draftInvoiceIds = new Set<string>();
      for (const line of (linkedLines as any[]) || []) {
        if (line.invoices?.status !== "draft") continue;
        const entry: any = data;
        const dateStr = new Date(entry.date).toLocaleDateString("fr-BE", {
          day: "2-digit", month: "2-digit", year: "numeric",
        });
        let description = `${entry.description || "Time entry"} (${dateStr})`;
        if (entry.client_id && entry.client_id !== line.invoices.client_id) {
          const { data: source, error: sourceError } = await supabase.from("clients").select("id, company_name").eq("id", entry.client_id).single();
          if (sourceError) throw sourceError;
          description = sourceDescription(description, entry.client_id, line.invoices.client_id, [source]);
        }
        const { error: lineError } = await supabase
          .from("invoice_lines")
          .update({
            description,
            ...timeAmounts(entry.duration_minutes, Number(entry.hourly_rate || 0)),
          } as any)
          .eq("id", line.id);
        if (lineError) throw lineError;
        draftInvoiceIds.add(line.invoice_id);
      }

      // Recompute totals for affected draft invoices
      for (const invId of draftInvoiceIds) {
        const { data: allLines, error: allLinesError } = await supabase
          .from("invoice_lines")
          .select("line_total, vat_rate")
          .eq("invoice_id", invId);
        if (allLinesError) throw allLinesError;
        const subtotal = (allLines || []).reduce((s, l: any) => s + Number(l.line_total || 0), 0);
        const vatAmount = (allLines || []).reduce(
          (s, l: any) => s + Number(l.line_total || 0) * (Number(l.vat_rate || 0) / 100),
          0
        );
        const { error: invoiceError } = await supabase
          .from("invoices")
          .update({
            subtotal: parseFloat(subtotal.toFixed(2)),
            vat_amount: parseFloat(vatAmount.toFixed(2)),
            total: parseFloat((subtotal + vatAmount).toFixed(2)),
          } as any)
          .eq("id", invId);
        if (invoiceError) throw invoiceError;
      }

      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["time_entries"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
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
          invoice_id: null,
        } as any)
        .eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["time_entries"] }),
  });
}

export function useSetApprovalStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, status }: { ids: string[]; status: "draft" | "submitted" | "approved" }) => {
      if (!ids.length) return;
      const { error } = await supabase.from("time_entries").update({ approval_status: status }).in("id", ids);
      if (error) throw error;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["time_entries"] }),
  });
}
