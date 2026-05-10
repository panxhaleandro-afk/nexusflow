import { describe, it, expect } from "vitest";
import { loginSchema, signupSchema, contactSchema, useRateLimiter } from "@/lib/validation";

describe("loginSchema", () => {
  it("accepts a valid email + password", () => {
    expect(loginSchema.safeParse({ email: "user@example.com", password: "secret123" }).success).toBe(true);
  });
  it("rejects invalid email", () => {
    const r = loginSchema.safeParse({ email: "not-an-email", password: "secret123" });
    expect(r.success).toBe(false);
  });
  it("rejects short password", () => {
    const r = loginSchema.safeParse({ email: "a@b.co", password: "12" });
    expect(r.success).toBe(false);
  });
  it("trims email", () => {
    const r = loginSchema.safeParse({ email: "  user@example.com  ", password: "secret123" });
    expect(r.success && r.data.email).toBe("user@example.com");
  });
});

describe("signupSchema", () => {
  it("requires fullName", () => {
    const r = signupSchema.safeParse({ fullName: "", email: "a@b.co", password: "secret123" });
    expect(r.success).toBe(false);
  });
  it("accepts valid signup", () => {
    const r = signupSchema.safeParse({ fullName: "Jane Doe", email: "a@b.co", password: "secret123" });
    expect(r.success).toBe(true);
  });
});

describe("contactSchema", () => {
  it("rejects empty message", () => {
    const r = contactSchema.safeParse({ name: "Jane", email: "a@b.co", message: "" });
    expect(r.success).toBe(false);
  });
  it("rejects message > 2000 chars", () => {
    const r = contactSchema.safeParse({ name: "Jane", email: "a@b.co", message: "x".repeat(2001) });
    expect(r.success).toBe(false);
  });
});

describe("useRateLimiter", () => {
  it("allows first call, blocks second within cooldown", () => {
    const rl = useRateLimiter(1000);
    expect(rl.canProceed()).toBe(true);
    expect(rl.canProceed()).toBe(false);
  });
});
