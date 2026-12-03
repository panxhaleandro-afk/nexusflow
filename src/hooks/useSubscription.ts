import { SUBSCRIPTION_PRICING } from "@/lib/subscriptionPricing";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { differenceInDays } from "date-fns";

export type SubscriptionPlan = "freemium" | "pro" | "enterprise";

export interface Subscription {
  id: string;
  user_id: string;
  plan: SubscriptionPlan;
  billing_period: "monthly" | "yearly";
  trial_ends_at: string | null;
  created_at: string;
  updated_at: string;
}

const FULL_ACCESS_EMAILS = ["lpanxha@gmail.com", "panxhaarmida@gmail.com"];

export function useSubscription() {
  const { user } = useAuth();
  const hasFullAccessOverride = !!user?.email && FULL_ACCESS_EMAILS.includes(user.email.toLowerCase());

  const query = useQuery({
    queryKey: ["subscription", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscriptions" as any)
        .select("*")
        .eq("user_id", user!.id)
        .maybeSingle();
      if (error) throw error;
      return data as unknown as Subscription | null;
    },
    enabled: !!user,
  });

  const sub = query.data;
  const now = new Date();
  const trialEndsAt = sub?.trial_ends_at ? new Date(sub.trial_ends_at) : null;
  const isTrialExpired = trialEndsAt ? trialEndsAt < now : false;
  const isTrialing = (sub?.plan === "pro" || sub?.plan === "enterprise") && trialEndsAt !== null && !isTrialExpired;
  const trialDaysLeft = trialEndsAt && !isTrialExpired ? Math.max(0, differenceInDays(trialEndsAt, now)) : 0;

  // If pro trial expired, effective plan is freemium
  const effectivePlan: SubscriptionPlan =
    (sub?.plan === "pro" || sub?.plan === "enterprise") && isTrialExpired ? "freemium" : (sub?.plan ?? "freemium");

  return {
    ...query,
    subscription: sub,
    clientLimit: SUBSCRIPTION_PRICING[hasFullAccessOverride ? "enterprise" : effectivePlan].clientLimit,
    plan: hasFullAccessOverride ? ("enterprise" as SubscriptionPlan) : effectivePlan,
    isTrialing: hasFullAccessOverride ? false : isTrialing,
    trialDaysLeft: hasFullAccessOverride ? 0 : trialDaysLeft,
    isFreemium: hasFullAccessOverride ? false : effectivePlan === "freemium",
    isPro: hasFullAccessOverride ? true : (effectivePlan === "pro" || effectivePlan === "enterprise"),
  };
}

export function useUpdateSubscription() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async (updates: { plan: SubscriptionPlan; billing_period?: string; trial_ends_at?: string | null }) => {
      // Try update first
      const { data: updated, error: updateErr } = await supabase
        .from("subscriptions" as any)
        .update(updates)
        .eq("user_id", user!.id)
        .select()
        .single();

      if (!updateErr) return updated;

      // If no row exists, insert instead
      if (updateErr.code === "PGRST116") {
        const { data: inserted, error: insertErr } = await supabase
          .from("subscriptions" as any)
          .insert({ user_id: user!.id, ...updates })
          .select()
          .single();
        if (insertErr) throw insertErr;
        return inserted;
      }

      throw updateErr;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["subscription"] });
    },
  });
}
