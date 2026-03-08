import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useObligationTypes() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["obligation_types"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("obligation_types")
        .select("*")
        .order("category")
        .order("name");
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}
