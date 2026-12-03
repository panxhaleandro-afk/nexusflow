export const SUBSCRIPTION_PRICING = {
  freemium: { monthly: 0, annual: 0, clientLimit: 2, includedUsers: 1, extraUserMonthly: 0, annualOnly: false },
  pro: { monthly: 8, annual: 96, clientLimit: 35, includedUsers: 1, extraUserMonthly: 8, annualOnly: false },
  enterprise: { monthly: 62, annual: 744, clientLimit: Infinity, includedUsers: Infinity, extraUserMonthly: 0, annualOnly: true },
} as const;

export function canAddClient(plan: keyof typeof SUBSCRIPTION_PRICING, count: number): boolean {
  return count < SUBSCRIPTION_PRICING[plan].clientLimit;
}

export function proMonthlyTotal(users: number): number {
  return SUBSCRIPTION_PRICING.pro.monthly + Math.max(0, users - SUBSCRIPTION_PRICING.pro.includedUsers) * SUBSCRIPTION_PRICING.pro.extraUserMonthly;
}