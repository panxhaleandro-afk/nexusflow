import { expect, it } from "vitest";
import { SUBSCRIPTION_PRICING, canAddClient, proMonthlyTotal } from "@/lib/subscriptionPricing";

it("Pro costs 8 euros per month", () => {
  expect(SUBSCRIPTION_PRICING.pro.monthly).toBe(8);
});
it("Pro allows 35 clients and no 36th client", () => {
  expect(canAddClient("pro", 34)).toBe(true);
  expect(canAddClient("pro", 35)).toBe(false);
});
it("each additional Pro user costs 8 euros monthly", () => {
  expect(proMonthlyTotal(1)).toBe(8);
  expect(proMonthlyTotal(2)).toBe(16);
  expect(proMonthlyTotal(3)).toBe(24);
});
it("Enterprise is 62 euros monthly equivalent, paid as 744 annually only", () => {
  expect(SUBSCRIPTION_PRICING.enterprise.monthly).toBe(62);
  expect(SUBSCRIPTION_PRICING.enterprise.annual).toBe(744);
  expect(SUBSCRIPTION_PRICING.enterprise.annualOnly).toBe(true);
  expect(SUBSCRIPTION_PRICING.enterprise.annual).toBe(SUBSCRIPTION_PRICING.enterprise.monthly * 12);
});