import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Adresse email invalide").max(255),
  password: z.string().min(6, "Minimum 6 caractères").max(128),
});

export const signupSchema = z.object({
  fullName: z.string().trim().min(1, "Nom requis").max(100, "Maximum 100 caractères"),
  email: z.string().trim().email("Adresse email invalide").max(255),
  password: z.string().min(6, "Minimum 6 caractères").max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Adresse email invalide").max(255),
});

export const contactSchema = z.object({
  name: z.string().trim().min(1, "Nom requis").max(100, "Maximum 100 caractères"),
  email: z.string().trim().email("Adresse email invalide").max(255),
  message: z.string().trim().min(1, "Message requis").max(2000, "Maximum 2000 caractères"),
});

/** Simple client-side rate limiter. Returns true if action is allowed. */
export function useRateLimiter(cooldownMs: number) {
  let lastCall = 0;
  return {
    canProceed: () => {
      const now = Date.now();
      if (now - lastCall < cooldownMs) return false;
      lastCall = now;
      return true;
    },
  };
}

// React hook version
import { useRef, useCallback } from "react";

export function useClientRateLimit(cooldownMs: number) {
  const lastCall = useRef(0);
  const canProceed = useCallback(() => {
    const now = Date.now();
    if (now - lastCall.current < cooldownMs) return false;
    lastCall.current = now;
    return true;
  }, [cooldownMs]);
  return canProceed;
}
