#!/usr/bin/env node
/**
 * Post-migration DB verification — runs the Annexe G security baseline
 * checks (RLS enabled, policies present, audit_log immutability, role
 * leaks, search_path on SECURITY DEFINER functions, private bucket
 * exposure) against the live database.
 *
 * Exits non-zero if any check fails so CI can block the release.
 *
 * Usage:
 *   node scripts/verify-db.mjs
 *   node scripts/verify-db.mjs --json
 *
 * Requires SUPABASE_DB_URL (managed secret) in the environment.
 *
 * Exit codes:
 *   0  → all checks passed, safe to tag release
 *   1  → one or more security checks failed (build must fail)
 *   2  → could not connect / run verification (treat as failure)
 */

import { spawn } from "node:child_process";

const JSON_OUT = process.argv.includes("--json");
const DB_URL = process.env.SUPABASE_DB_URL;

if (!DB_URL) {
  const msg = "SUPABASE_DB_URL is not set — cannot run DB verification.";
  console.error(JSON_OUT ? JSON.stringify({ ok: false, error: msg }) : `❌ ${msg}`);
  process.exit(2);
}

// ---- Annexe G one-shot verification block (mirrors DEPLOYMENT.md §G.13) ----
const VERIFY_SQL = `
DO $$
DECLARE
  v_no_rls        int;
  v_no_policy     int;
  v_role_leak     int;
  v_perm          int;
  v_audit_writable int;
  v_definer_leak  int;
  v_public_bucket int;
BEGIN
  -- 1. Tables in public without RLS
  SELECT count(*) INTO v_no_rls
  FROM pg_tables t
  WHERE t.schemaname = 'public'
    AND NOT EXISTS (
      SELECT 1 FROM pg_class c
      JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE c.relname = t.tablename
        AND n.nspname = 'public'
        AND c.relrowsecurity = true
    );

  -- 2. Tables with RLS enabled but no policy (effectively locked but suspicious)
  SELECT count(*) INTO v_no_policy
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public'
    AND c.relkind = 'r'
    AND c.relrowsecurity = true
    AND NOT EXISTS (SELECT 1 FROM pg_policies p WHERE p.schemaname = 'public' AND p.tablename = c.relname);

  -- 3. Policies leaking to anon/public role on sensitive tables
  SELECT count(*) INTO v_role_leak
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN ('clients','invoices','invoice_lines','credit_notes','expenses',
                      'time_entries','kyc_documents','aml_assessments','ubo_records',
                      'audit_log','client_compliance','gdpr_data_requests','subscriptions',
                      'user_roles','company_profiles','contact_persons')
    AND ('anon' = ANY(roles) OR 'public' = ANY(roles))
    AND cmd <> 'SELECT';

  -- 4. Overly permissive policies (USING true on sensitive tables)
  SELECT count(*) INTO v_perm
  FROM pg_policies
  WHERE schemaname = 'public'
    AND qual = 'true'
    AND tablename IN ('clients','invoices','kyc_documents','aml_assessments',
                      'audit_log','user_roles','subscriptions');

  -- 5. audit_log / invoice_reminders must be append-only (no UPDATE/DELETE policies)
  SELECT count(*) INTO v_audit_writable
  FROM pg_policies
  WHERE schemaname = 'public'
    AND tablename IN ('audit_log','invoice_reminders')
    AND cmd IN ('UPDATE','DELETE');

  -- 6. SECURITY DEFINER functions without fixed search_path
  SELECT count(*) INTO v_definer_leak
  FROM pg_proc p
  JOIN pg_namespace n ON n.oid = p.pronamespace
  WHERE n.nspname = 'public'
    AND p.prosecdef = true
    AND NOT EXISTS (
      SELECT 1 FROM unnest(coalesce(p.proconfig, ARRAY[]::text[])) cfg
      WHERE cfg LIKE 'search_path=%'
    );

  -- 7. Sensitive storage buckets must not be public
  SELECT count(*) INTO v_public_bucket
  FROM storage.buckets
  WHERE id IN ('kyc-documents','deadline-documents','client-documents','expense-documents')
    AND public = true;

  RAISE NOTICE 'no_rls=%, no_policy=%, role_leak=%, perm=%, audit_writable=%, definer_leak=%, public_bucket=%',
    v_no_rls, v_no_policy, v_role_leak, v_perm, v_audit_writable, v_definer_leak, v_public_bucket;

  IF v_no_rls + v_no_policy + v_role_leak + v_perm + v_audit_writable + v_definer_leak + v_public_bucket > 0 THEN
    RAISE EXCEPTION 'DB verification FAILED — no_rls=%, no_policy=%, role_leak=%, perm=%, audit_writable=%, definer_leak=%, public_bucket=%',
      v_no_rls, v_no_policy, v_role_leak, v_perm, v_audit_writable, v_definer_leak, v_public_bucket;
  END IF;
END $$;
`;

function runPsql(sql) {
  return new Promise((resolve) => {
    const child = spawn("psql", [DB_URL, "-v", "ON_ERROR_STOP=1", "-X", "-q", "-f", "-"], {
      stdio: ["pipe", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (d) => (stdout += d.toString()));
    child.stderr.on("data", (d) => (stderr += d.toString()));
    child.on("error", (err) => resolve({ code: 2, stdout, stderr: err.message }));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
    child.stdin.write(sql);
    child.stdin.end();
  });
}

(async () => {
  if (!JSON_OUT) console.log("\n🔒 Post-migration DB verification (Annexe G)\n");

  const { code, stdout, stderr } = await runPsql(VERIFY_SQL);

  // Extract the NOTICE counters for reporting
  const noticeMatch = (stdout + stderr).match(
    /no_rls=(\d+), no_policy=(\d+), role_leak=(\d+), perm=(\d+), audit_writable=(\d+), definer_leak=(\d+), public_bucket=(\d+)/
  );
  const counters = noticeMatch
    ? {
        no_rls: +noticeMatch[1],
        no_policy: +noticeMatch[2],
        role_leak: +noticeMatch[3],
        perm: +noticeMatch[4],
        audit_writable: +noticeMatch[5],
        definer_leak: +noticeMatch[6],
        public_bucket: +noticeMatch[7],
      }
    : null;

  const passed = code === 0;

  if (JSON_OUT) {
    console.log(
      JSON.stringify(
        { ok: passed, exit_code: code, counters, stderr: stderr.trim() || null },
        null,
        2
      )
    );
  } else {
    if (counters) {
      console.log("Counters:");
      for (const [k, v] of Object.entries(counters)) {
        const icon = v === 0 ? "✅" : "❌";
        console.log(`  ${icon} ${k}: ${v}`);
      }
    }
    if (passed) {
      console.log("\n✅ All RLS / policy / immutability checks passed.\n");
    } else {
      console.log(`\n❌ DB verification failed (psql exit ${code}).`);
      if (stderr.trim()) console.log(stderr.trim());
      console.log("\nSee DEPLOYMENT.md → Annexe G for the full check catalog.\n");
    }
  }

  if (!passed) process.exit(code === 2 ? 2 : 1);
  process.exit(0);
})();
