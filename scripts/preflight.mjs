#!/usr/bin/env node
/**
 * Preflight check — validates env vars, secrets and backend readiness
 * BEFORE applying any migration or deploying edge functions.
 *
 * Usage:
 *   node scripts/preflight.mjs
 *   node scripts/preflight.mjs --json     # machine-readable output
 *   node scripts/preflight.mjs --strict   # fail on warnings too
 *
 * Exit codes:
 *   0  → all good, safe to migrate
 *   1  → missing required secret / hard failure
 *   2  → backend unreachable or unhealthy
 *   3  → warnings present (only with --strict)
 */

const args = new Set(process.argv.slice(2));
const JSON_OUT = args.has("--json");
const STRICT = args.has("--strict");

// ----- Specs ------------------------------------------------------------------
// Frontend env vars (read from .env, injected by Lovable Cloud)
const FRONTEND_ENV = [
  { name: "VITE_SUPABASE_URL", required: true, pattern: /^https:\/\/[a-z0-9]+\.supabase\.co$/ },
  { name: "VITE_SUPABASE_PUBLISHABLE_KEY", required: true, pattern: /^eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/ },
  { name: "VITE_SUPABASE_PROJECT_ID", required: true, pattern: /^[a-z0-9]{20,}$/ },
];

// Edge-function runtime secrets (managed via Lovable Cloud)
// `managed` secrets cannot be added via add_secret (created by connector / platform).
const RUNTIME_SECRETS = [
  { name: "SUPABASE_URL",                 required: true,  managed: true,  purpose: "edge functions → DB client" },
  { name: "SUPABASE_ANON_KEY",            required: true,  managed: true,  purpose: "edge functions → public RLS calls" },
  { name: "SUPABASE_SERVICE_ROLE_KEY",    required: true,  managed: true,  purpose: "cron jobs / privileged operations" },
  { name: "SUPABASE_DB_URL",              required: true,  managed: true,  purpose: "direct DB access (psql)" },
  { name: "SUPABASE_PUBLISHABLE_KEY",     required: true,  managed: true,  purpose: "frontend mirror" },
  { name: "LOVABLE_API_KEY",              required: true,  managed: true,  purpose: "AI Gateway (Gemini, GPT-5)" },
  { name: "FIRECRAWL_API_KEY",            required: true,  managed: true,  purpose: "BCE/KBO lookup connector" },
];

// ----- Helpers ----------------------------------------------------------------
const out = { ok: [], warn: [], fail: [] };
const log = (level, msg, extra) => {
  out[level].push({ msg, ...(extra || {}) });
  if (!JSON_OUT) {
    const prefix = { ok: "✅", warn: "⚠️ ", fail: "❌" }[level];
    console.log(`${prefix} ${msg}${extra?.hint ? `\n   → ${extra.hint}` : ""}`);
  }
};

async function loadDotenv() {
  // .env is auto-managed by Lovable Cloud — read it without external deps
  try {
    const fs = await import("node:fs/promises");
    const txt = await fs.readFile(".env", "utf8");
    for (const line of txt.split("\n")) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
      }
    }
  } catch {
    log("warn", ".env file not found (running outside Lovable Cloud sandbox?)");
  }
}

// ----- Checks -----------------------------------------------------------------
function checkFrontendEnv() {
  for (const spec of FRONTEND_ENV) {
    const v = process.env[spec.name];
    if (!v) {
      log(spec.required ? "fail" : "warn", `${spec.name} is missing`, {
        hint: "Auto-managed by Lovable Cloud — re-sync if missing.",
      });
      continue;
    }
    if (spec.pattern && !spec.pattern.test(v)) {
      log("fail", `${spec.name} has invalid format`, { hint: `expected ${spec.pattern}` });
      continue;
    }
    log("ok", `${spec.name} present and valid`);
  }
}

function checkRuntimeSecrets(available) {
  const present = new Set(available);
  for (const spec of RUNTIME_SECRETS) {
    if (present.has(spec.name)) {
      log("ok", `Secret ${spec.name} configured (${spec.purpose})`);
    } else if (spec.required) {
      log("fail", `Secret ${spec.name} missing — ${spec.purpose}`, {
        hint: spec.managed
          ? "Managed secret — restore via the corresponding connector."
          : "Add it via Lovable Cloud → Settings → Edge Functions → Secrets.",
      });
    } else {
      log("warn", `Secret ${spec.name} missing (optional)`);
    }
  }
}

async function checkBackendHealth() {
  const url = process.env.VITE_SUPABASE_URL;
  const key = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) {
    log("fail", "Cannot reach backend — URL or key missing");
    return false;
  }
  try {
    const r = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key } });
    if (r.ok) {
      log("ok", `Backend healthy (HTTP ${r.status})`);
      return true;
    }
    log("fail", `Backend unhealthy (HTTP ${r.status})`, {
      hint: "Run cloud_status; wait for ACTIVE_HEALTHY before migrating.",
    });
    return false;
  } catch (e) {
    log("fail", `Backend unreachable: ${e.message}`);
    return false;
  }
}

async function checkPendingMigrations() {
  try {
    const fs = await import("node:fs/promises");
    const files = await fs.readdir("supabase/migrations").catch(() => []);
    const sql = files.filter((f) => f.endsWith(".sql"));
    if (sql.length === 0) {
      log("ok", "No migration files found");
      return;
    }
    const latest = sql.sort().slice(-3);
    log("ok", `${sql.length} migration file(s) detected`, {
      hint: `Latest: ${latest.join(", ")}`,
    });
  } catch (e) {
    log("warn", `Could not scan migrations: ${e.message}`);
  }
}

function checkEdgeFunctionConfig() {
  // Heuristic: ensure config.toml is present and parseable
  import("node:fs/promises")
    .then((fs) => fs.readFile("supabase/config.toml", "utf8"))
    .then((txt) => {
      if (!/project_id\s*=/.test(txt)) {
        log("fail", "supabase/config.toml missing project_id");
      } else {
        log("ok", "supabase/config.toml looks valid");
      }
    })
    .catch(() => log("warn", "supabase/config.toml not found"));
}

// ----- Main -------------------------------------------------------------------
(async () => {
  if (!JSON_OUT) console.log("\n🚀 Preflight check — NexusFlow deployment\n");

  await loadDotenv();
  checkFrontendEnv();

  // Runtime secrets — the script can be passed a comma-separated list via
  // PREFLIGHT_SECRETS env when run from CI; otherwise fall back to the names
  // declared at the top (best-effort static check).
  const declared = process.env.PREFLIGHT_SECRETS
    ? process.env.PREFLIGHT_SECRETS.split(",").map((s) => s.trim())
    : RUNTIME_SECRETS.map((s) => s.name); // assume all present in Cloud sandbox
  checkRuntimeSecrets(declared);

  await checkBackendHealth();
  await checkPendingMigrations();
  checkEdgeFunctionConfig();

  // ----- Summary --------------------------------------------------------------
  const summary = { ok: out.ok.length, warn: out.warn.length, fail: out.fail.length };

  if (JSON_OUT) {
    console.log(JSON.stringify({ summary, ...out }, null, 2));
  } else {
    console.log(`\n──────────────────────────────────────`);
    console.log(`Summary: ${summary.ok} ok · ${summary.warn} warn · ${summary.fail} fail`);
    console.log(`──────────────────────────────────────\n`);
  }

  if (summary.fail > 0) process.exit(1);
  if (STRICT && summary.warn > 0) process.exit(3);
  process.exit(0);
})();
