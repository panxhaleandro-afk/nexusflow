// @vitest-environment node
import { describe, it, expect } from "vitest";
import { computeScore, riskLevelFor, nextReviewDate, gdprDueDate, needsPartnerApproval, missingDocuments } from "@/lib/compliance/riskScore";

const clean = { identity_verified: true, ubo_verified: true };

describe("AML risk scoring", () => {
  it("verified client without risk factors is low", () => {
    expect(computeScore(clean)).toBe(0);
    expect(riskLevelFor(clean)).toBe("low");
  });
  it("score 4 to 7 is medium", () => {
    expect(riskLevelFor({ ...clean, sensitive_sector: true, cash_intensive: true })).toBe("medium");
  });
  it("score 8+ is high", () => {
    expect(riskLevelFor({ ...clean, unclear_funds: true, unusual_behaviour: true, complex_structure: true })).toBe("high");
  });
  it("PEP always forces high", () => {
    expect(riskLevelFor({ ...clean, pep: true })).toBe("high");
  });
  it("unverified UBO counts as a risk", () => {
    expect(computeScore({ identity_verified: true, ubo_verified: false })).toBe(2);
  });
  it("only high risk needs partner approval", () => {
    expect(needsPartnerApproval("high")).toBe(true);
    expect(needsPartnerApproval("medium")).toBe(false);
  });
});

describe("review dates", () => {
  const from = new Date(2026, 10, 28);
  it("high = 1 year, medium = 3 years, low = 5 years", () => {
    expect(nextReviewDate(from, "high")).toBe("2027-11-28");
    expect(nextReviewDate(from, "medium")).toBe("2029-11-28");
    expect(nextReviewDate(from, "low")).toBe("2031-11-28");
  });
  it("custom delays override defaults", () => {
    expect(nextReviewDate(from, "low", { high: 1, medium: 2, low: 3 })).toBe("2029-11-28");
  });
  it("GDPR requests are due 30 days after receipt", () => {
    expect(gdprDueDate("2026-11-28")).toBe("2026-12-28");
  });
});

describe("required KYC documents", () => {
  it("high risk requires proof of funds", () => {
    expect(missingDocuments("high", ["eid", "ubo_extract", "proof_of_address"]).map((d) => d.type)).toEqual(["source_of_funds"]);
  });
  it("a passport satisfies identity", () => {
    expect(missingDocuments("low", ["passport", "ubo_extract"])).toEqual([]);
  });
});
