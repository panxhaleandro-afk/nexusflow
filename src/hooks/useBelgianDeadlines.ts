import { useMutation } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useCreateDeadlines } from "@/hooks/useDeadlines";
import { belgianDeadlines, withoutExisting } from "../../supabase/functions/_shared/recurrence";

/** The Belgian obligations of one client for a whole year; what already exists is left alone. */
export function useGenerateBelgianDeadlines() {
  const createDeadlines = useCreateDeadlines();
  return useMutation({
    mutationFn: async (params: { clientId: string; clientType: "business" | "physical_person"; vatFrequency: "monthly" | "quarterly" | "none"; year: number }) => {
      const { data: existing, error } = await supabase.from("deadlines").select("client_id, title, occurrence_key").eq("client_id", params.clientId);
      if (error) throw error;
      const all = belgianDeadlines(params);
      const missing = withoutExisting(all, existing);
      await createDeadlines.mutateAsync(missing);
      return { inserted: missing.length, skipped: all.length - missing.length };
    },
  });
}
