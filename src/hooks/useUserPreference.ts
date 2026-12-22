import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

/**
 * Account-level persisted preference.
 * Stored in `public.user_preferences` keyed by (user_id, key).
 * Falls back to localStorage cache for instant first paint, then syncs from DB.
 */
export function useUserPreference<T>(key: string, defaultValue: T) {
  const { user } = useAuth();
  const lsKey = `pref:${key}`;

  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(lsKey);
      return raw != null ? (JSON.parse(raw) as T) : defaultValue;
    } catch {
      return defaultValue;
    }
  });
  const [loaded, setLoaded] = useState(false);
  const lastSavedRef = useRef<string | null>(null);

  // Load from DB once user is available
  useEffect(() => {
    if (!user) {
      setLoaded(true);
      return;
    }
    let cancelled = false;
    (async () => {
      const { data } = await supabase
        .from("user_preferences")
        .select("value")
        .eq("user_id", user.id)
        .eq("key", key)
        .maybeSingle();
      if (cancelled) return;
      if (data && data.value !== undefined && data.value !== null) {
        const v = (data.value as any)?.v ?? data.value;
        setValue(v as T);
        lastSavedRef.current = JSON.stringify(v);
        try { localStorage.setItem(lsKey, JSON.stringify(v)); } catch { /* storage unavailable: keep the in-memory value */ }
      }
      setLoaded(true);
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, key]);

  // Persist on change (after initial load), debounced
  useEffect(() => {
    try { localStorage.setItem(lsKey, JSON.stringify(value)); } catch { /* storage unavailable: keep the in-memory value */ }
    if (!loaded || !user) return;
    const serialized = JSON.stringify(value);
    if (serialized === lastSavedRef.current) return;
    const t = setTimeout(async () => {
      lastSavedRef.current = serialized;
      await supabase
        .from("user_preferences")
        .upsert(
          { user_id: user.id, key, value: { v: value } as any },
          { onConflict: "user_id,key" }
        );
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, loaded, user?.id, key]);

  const reset = useCallback(() => setValue(defaultValue), [defaultValue]);

  return [value, setValue, { loaded, reset }] as const;
}
