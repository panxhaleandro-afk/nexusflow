import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { OdooTransmission } from "@/lib/odooTransmissions";

export function useOdooTransmissions() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["odoo-transmissions", user?.id],
    enabled: !!user,
    refetchInterval: 60_000,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("odoo_sync_log")
        .select("id, action, ok, message, created_at, invoice_id, invoices(invoice_number, odoo_name, clients(company_name))")
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw error;
      return (data ?? []) as unknown as OdooTransmission[];
    },
  });
}
