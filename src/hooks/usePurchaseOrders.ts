import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useNextPoNumber() {
  const { user } = useAuth();
  return async () => {
    const { data, error } = await supabase.rpc("next_po_number", { _user_id: user!.id } as any);
    if (error) throw error;
    return data as string;
  };
}

export function usePurchaseOrders() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["purchase_orders"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("purchase_orders" as any)
        .select("*, clients(company_name)")
        .order("created_at", { ascending: false });
      if (error) throw error;
      return data as any[];
    },
    enabled: !!user,
  });
}

export function useCreatePurchaseOrder() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (po: {
      client_id: string;
      po_number: string;
      issue_date?: string;
      validity_date?: string | null;
      subtotal: number;
      vat_amount: number;
      total: number;
      notes?: string;
      lines: { description: string; quantity: number; unit_price: number; vat_rate: number; line_total: number }[];
    }) => {
      const { lines, ...poData } = po;
      const { data: created, error } = await supabase
        .from("purchase_orders" as any)
        .insert({ ...poData, created_by: user!.id } as any)
        .select()
        .single();
      if (error) throw error;

      if (lines.length > 0) {
        const { error: lineErr } = await supabase
          .from("purchase_order_lines" as any)
          .insert(lines.map((l) => ({ ...l, purchase_order_id: (created as any).id })) as any);
        if (lineErr) throw lineErr;
      }
      return created;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["purchase_orders"] });
    },
  });
}

export function useUpdatePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...updates }: { id: string; [key: string]: any }) => {
      const { data, error } = await supabase
        .from("purchase_orders" as any)
        .update(updates as any)
        .eq("id", id)
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["purchase_orders"] }),
  });
}

export function useDeletePurchaseOrder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("purchase_orders" as any).delete().eq("id", id);
      if (error) throw error;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["purchase_orders"] }),
  });
}
