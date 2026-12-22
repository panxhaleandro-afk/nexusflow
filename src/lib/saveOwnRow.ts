import { supabase } from "@/integrations/supabase/client";

/**
 * Saves the user's single settings row. Not an upsert: ON CONFLICT DO UPDATE needs read access
 * to every written column, and the API key columns are write-only.
 */
export async function saveOwnRow(table: "company_profiles" | "odoo_settings", userId: string, values: Record<string, unknown>) {
  const row = { ...values, user_id: userId };
  const { data, error } = await supabase.from(table).update(row as never).eq("user_id", userId).select("user_id");
  if (error || data?.length) return { error };
  return supabase.from(table).insert(row as never);
}
