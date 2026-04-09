import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useSuppliers() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["suppliers"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("suppliers")
        .select("*")
        .order("company_name");
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });
}

export function useCreateSupplier() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (supplier: {
      company_name: string;
      vat_number?: string;
      address?: string;
      postal_code?: string;
      city?: string;
      country?: string;
      contact_person?: string;
      email?: string;
      phone?: string;
      notes?: string;
    }) => {
      const { data, error } = await supabase
        .from("suppliers")
        .insert({ ...supplier, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["suppliers"] }),
  });
}
