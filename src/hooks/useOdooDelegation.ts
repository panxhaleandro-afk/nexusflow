import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export function useOdooDelegation() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["odoo-delegation", user?.id],
    enabled: !!user,
    queryFn: async () => {
      if (!user) return false;
      const { data, error } = await supabase.from("odoo_settings").select("enabled").eq("user_id", user.id).maybeSingle();
      if (error) throw error;
      return data?.enabled === true;
    },
  });
}