import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface CompanyProfile {
  id: string;
  user_id: string;
  company_name: string | null;
  vat_number: string | null;
  address: string | null;
  postal_code: string | null;
  city: string | null;
  country: string | null;
  phone: string | null;
  email: string | null;
  iban: string | null;
  bic: string | null;
  logo_url: string | null;
  accent_color: string | null;
  secondary_color: string | null;
  payment_terms: string | null;
  late_penalty_text: string | null;
  legal_mentions: string | null;
  footer_text: string | null;
  ago_deadline_days_before: number | null;
  default_vat_rate: number | null;
  vat_registration_date: string | null;
  spf_vat_iban?: string | null;
  spf_vat_bic?: string | null;
  spf_va_iban?: string | null;
  spf_va_bic?: string | null;
}

// Explicit list: peppol_api_key is not readable from the browser, so "*" would be refused.
const PROFILE_COLUMNS = "id, user_id, company_name, vat_number, address, postal_code, city, country, phone, email, iban, bic, logo_url, accent_color, secondary_color, payment_terms, late_penalty_text, legal_mentions, footer_text, ago_deadline_days_before, default_vat_rate, vat_registration_date, spf_vat_iban, spf_vat_bic, spf_va_iban, spf_va_bic";

export function useCompanyProfile() {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["company_profile"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("company_profiles" as any)
        .select(PROFILE_COLUMNS)
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return (data as unknown) as CompanyProfile | null;
    },
    enabled: !!user,
  });
}

export function useUpsertCompanyProfile() {
  const qc = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (profile: Partial<CompanyProfile>) => {
      const { data: existing } = await supabase
        .from("company_profiles" as any)
        .select("id")
        .eq("user_id", user!.id)
        .maybeSingle();

      if (existing) {
        const { data, error } = await supabase
          .from("company_profiles" as any)
          .update(profile as any)
          .eq("id", (existing as any).id)
          .select(PROFILE_COLUMNS)
          .single();
        if (error) throw error;
        return data;
      } else {
        const { data, error } = await supabase
          .from("company_profiles" as any)
          .insert({ ...profile, user_id: user!.id } as any)
          .select(PROFILE_COLUMNS)
          .single();
        if (error) throw error;
        return data;
      }
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["company_profile"] }),
  });
}
