import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export function useAmlAssessments(clientId: string | undefined) {
  return useQuery({
    queryKey: ["aml_assessments", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("aml_assessments")
        .select("*")
        .eq("client_id", clientId!)
        .order("assessment_date", { ascending: false });
      if (error) throw error;
      return data;
    },
    enabled: !!clientId,
  });
}

export function useAddAmlAssessment() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (assessment: {
      clientId: string;
      pepStatus: boolean;
      highRiskCountry: boolean;
      complexStructure: boolean;
      cashIntensive: boolean;
      sourceOfFunds?: string;
      businessActivity?: string;
      overallRisk: string;
      assessorNotes?: string;
    }) => {
      const { error } = await supabase.from("aml_assessments").insert({
        client_id: assessment.clientId,
        created_by: user!.id,
        pep_status: assessment.pepStatus,
        high_risk_country: assessment.highRiskCountry,
        complex_structure: assessment.complexStructure,
        cash_intensive: assessment.cashIntensive,
        source_of_funds: assessment.sourceOfFunds || null,
        business_activity: assessment.businessActivity || null,
        overall_risk: assessment.overallRisk,
        assessor_notes: assessment.assessorNotes || null,
      });
      if (error) throw error;
    },
    onSuccess: (_, vars) =>
      queryClient.invalidateQueries({ queryKey: ["aml_assessments", vars.clientId] }),
  });
}
