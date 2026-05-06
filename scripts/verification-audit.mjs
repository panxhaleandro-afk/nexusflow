#!/usr/bin/env node
/**
 * Verification audit — runs the Annexe G security queries, captures
 * counts + offending rows, and persists a versioned artifact linked
 * to the deployment tag (read from --tag, $RELEASE_TAG, or git).
 *
 * Outputs (in --out, default /mnt/documents/verification-audits or ./audits):
 *   - verification-<TAG>-<timestamp>.json    (machine-readable, full detail)
 *   - verification-<TAG>-<timestamp>.md      (human summary for RELEASES.md)
 *   - verification-latest.json               (symlink-style copy)
 *
 * Usage:
 *   node scripts/verification-audit.mjs --tag v1.4.2
 *   node scripts/verification-audit.mjs --tag v1.4.2 --out ./audits
 *   RELEASE_TAG=v1.4.2 node scripts/verification-audit.mjs
 *
 * Requires SUPABASE_DB_URL.
 *
 * Exit codes:
 *   0 → all checks passed (artifact records SUCCESS)
 *   1 → one or more checks failed (artifact records FAILURE; build should fail)
 *   2 → could not run queries / missing env
 */

import { spawn, spawnSync } from "node:child_process";
import { mkdir, writeFile, copyFile, stat, readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// ----- Args -----------------------------------------------------------------
const args = process.argv.slice(2);
const getArg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const hasFlag = (k) => args.includes(k);

let TAG = getArg("--tag", process.env.RELEASE_TAG || null);
const OUT_ARG = getArg("--out", null);
const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const ENV_ARG = getArg("--env", process.env.DEPLOY_ENV || process.env.NODE_ENV || null);
const STRICT = hasFlag("--strict"); // treat warnings as critical

// ----- Environment resolution ----------------------------------------------
// Precedence: --env / DEPLOY_ENV / NODE_ENV → infer from --tag / RELEASE_TAG → "dev".
// Tag heuristics:
//   - "vX.Y.Z"                 → prod
//   - contains "rc", "staging", "stg", "beta" → staging
//   - "dev", "snapshot", "dirty", untagged    → dev
function inferEnvFromTag(tag) {
  if (!tag) return "dev";
  const t = tag.toLowerCase();
  if (/(^|[-_])(rc\d*|staging|stg|beta)([-_.]|$)/.test(t)) return "staging";
  if (/^v?\d+\.\d+\.\d+$/.test(t)) return "prod";
  if (/(dev|snapshot|dirty|untagged)/.test(t)) return "dev";
  return "prod"; // default for any other clean tag
}
function normaliseEnv(e) {
  if (!e) return null;
  const v = e.toLowerCase();
  if (["prod", "production", "live"].includes(v)) return "prod";
  if (["staging", "stg", "preprod", "pre-prod"].includes(v)) return "staging";
  if (["dev", "development", "local", "test"].includes(v)) return "dev";
  return null;
}
const RESOLVED_ENV = normaliseEnv(ENV_ARG) || inferEnvFromTag(TAG);

function resolveConfigPath() {
  const explicit = getArg("--config", null);
  if (explicit) return { path: explicit, source: "flag" };
  const envPath = process.env.VERIFICATION_CONFIG;
  if (envPath) return { path: envPath, source: "env:VERIFICATION_CONFIG" };
  const perEnv = path.join(SCRIPT_DIR, `verification-checks.${RESOLVED_ENV}.config.json`);
  const fallback = path.join(SCRIPT_DIR, "verification-checks.config.json");
  return { path: perEnv, fallback, source: `env:${RESOLVED_ENV}` };
}
const CONFIG_RESOLUTION = resolveConfigPath();
const CONFIG_ARG = CONFIG_RESOLUTION.path;

// ----- Severity config ------------------------------------------------------
async function tryLoad(p) {
  const raw = await readFile(p, "utf8");
  const cfg = JSON.parse(raw);
  return {
    default_severity: cfg.default_severity === "warning" ? "warning" : "critical",
    checks: cfg.checks || {},
    source: p,
  };
}
async function loadSeverityConfig(p) {
  try {
    return await tryLoad(p);
  } catch (e) {
    if (CONFIG_RESOLUTION.fallback) {
      try {
        const cfg = await tryLoad(CONFIG_RESOLUTION.fallback);
        console.warn(`⚠️  Per-env config not found (${p}); using fallback ${CONFIG_RESOLUTION.fallback}.`);
        return cfg;
      } catch (e2) {
        console.warn(`⚠️  Could not load fallback config (${CONFIG_RESOLUTION.fallback}): ${e2.message}.`);
      }
    }
    console.warn(`⚠️  Could not load severity config (${p}): ${e.message}. Using fail-closed defaults.`);
    return { default_severity: "critical", checks: {}, source: null };
  }
}
function severityFor(cfg, id) {
  const entry = cfg.checks[id];
  const sev = entry?.severity === "warning" ? "warning" : entry?.severity === "critical" ? "critical" : cfg.default_severity;
  if (STRICT && sev === "warning") return "critical";
  return sev;
}
function thresholdFor(cfg, id) {
  // Maximum number of offending rows tolerated before the check is considered failed.
  // Default: 0 (any offending row fails the check). --strict forces 0 everywhere.
  if (STRICT) return 0;
  const entry = cfg.checks[id];
  const t = entry?.threshold;
  if (typeof t === "number" && Number.isFinite(t) && t >= 0) return Math.floor(t);
  const d = cfg.default_threshold;
  if (typeof d === "number" && Number.isFinite(d) && d >= 0) return Math.floor(d);
  return 0;
}
function rowLimitFor(cfg, id) {
  // Maximum number of offending rows fetched from the DB. 0 = unlimited.
  // Used to bound query cost on large tables; threshold result is still reported
  // (the runner ensures the effective fetch is at least `threshold + 1`).
  const entry = cfg.checks[id];
  const r = entry?.row_limit;
  if (typeof r === "number" && Number.isFinite(r) && r >= 0) return Math.floor(r);
  const d = cfg.default_row_limit;
  if (typeof d === "number" && Number.isFinite(d) && d >= 0) return Math.floor(d);
  return 0;
}

const DB_URL = process.env.SUPABASE_DB_URL;
if (!DB_URL) {
  console.error("❌ SUPABASE_DB_URL not set");
  process.exit(2);
}

if (!TAG) {
  // Fallback: derive from git
  const r = spawnSync("git", ["describe", "--tags", "--always", "--dirty"], { encoding: "utf8" });
  TAG = r.status === 0 ? r.stdout.trim() : `untagged-${Date.now()}`;
}
const SAFE_TAG = TAG.replace(/[^A-Za-z0-9._-]/g, "_");

// ----- Sensitive table list (kept in sync with Annexe G/H) ------------------
const SENSITIVE_TABLES = [
  "clients","invoices","invoice_lines","credit_notes","credit_note_lines","expenses",
  "time_entries","kyc_documents","aml_assessments","ubo_records","audit_log",
  "client_compliance","gdpr_data_requests","subscriptions","user_roles",
  "company_profiles","contact_persons","client_mandates","client_acceptance",
  "client_correspondence","client_notes","documents","tasks","deadlines",
  "purchase_orders","purchase_order_lines","suppliers","email_templates",
  "invoice_reminders","pdf_parse_jobs","profiles",
];
const SENSITIVE_LIT = SENSITIVE_TABLES.map((t) => `'${t}'`).join(",");

// ----- Checks (each returns offending rows) ---------------------------------
const CHECKS = [
  {
    id: "no_rls",
    title: "Tables sans RLS",
    severity: "fail",
    sql: `SELECT c.relname AS table_name
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity=false
          ORDER BY 1;`,
  },
  {
    id: "rls_no_policy",
    title: "Tables avec RLS mais aucune policy",
    severity: "fail",
    sql: `SELECT c.relname AS table_name
          FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
          WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity=true
            AND NOT EXISTS (SELECT 1 FROM pg_policies p
                            WHERE p.schemaname='public' AND p.tablename=c.relname)
          ORDER BY 1;`,
  },
  {
    id: "anon_write_leak",
    title: "Policies non-SELECT exposées à anon/public sur tables sensibles",
    severity: "fail",
    sql: `SELECT tablename, policyname, cmd, roles::text AS roles
          FROM pg_policies
          WHERE schemaname='public'
            AND tablename IN (${SENSITIVE_LIT})
            AND ('anon' = ANY(roles) OR 'public' = ANY(roles))
            AND cmd <> 'SELECT'
          ORDER BY tablename, policyname;`,
  },
  {
    id: "permissive_using_true",
    title: "Policies USING true sur tables sensibles",
    severity: "fail",
    sql: `SELECT tablename, policyname, cmd
          FROM pg_policies
          WHERE schemaname='public'
            AND qual='true'
            AND tablename IN (${SENSITIVE_LIT})
          ORDER BY tablename, policyname;`,
  },
  {
    id: "audit_writable",
    title: "audit_log / invoice_reminders mutables",
    severity: "fail",
    sql: `SELECT tablename, policyname, cmd
          FROM pg_policies
          WHERE schemaname='public'
            AND tablename IN ('audit_log','invoice_reminders')
            AND cmd IN ('UPDATE','DELETE')
          ORDER BY 1,2;`,
  },
  {
    id: "definer_search_path",
    title: "Fonctions SECURITY DEFINER sans search_path figé",
    severity: "fail",
    sql: `SELECT p.proname AS function_name
          FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
          WHERE n.nspname='public' AND p.prosecdef=true
            AND NOT EXISTS (
              SELECT 1 FROM unnest(coalesce(p.proconfig, ARRAY[]::text[])) cfg
              WHERE cfg LIKE 'search_path=%')
          ORDER BY 1;`,
  },
  {
    id: "public_buckets",
    title: "Buckets sensibles marqués public",
    severity: "fail",
    sql: `SELECT id FROM storage.buckets
          WHERE id IN ('kyc-documents','client-documents','expense-documents','deadline-documents')
            AND public=true
          ORDER BY 1;`,
  },
];

// ----- Helpers --------------------------------------------------------------
function runPsqlJson(sql, limit = 0) {
  // Wrap query so psql returns a single JSON array. When `limit > 0`, cap the
  // inner result set to `limit` rows. The caller passes `limit + 1` so it can
  // detect truncation (i.e. there are MORE offending rows than fetched).
  const inner = sql.replace(/;\s*$/, "");
  const limited = limit > 0 ? `SELECT * FROM (${inner}) _src LIMIT ${limit}` : inner;
  const wrapped = `SELECT coalesce(json_agg(t), '[]'::json) FROM (${limited}) t;`;
  return new Promise((resolve) => {
    const child = spawn(
      "psql",
      [DB_URL, "-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-c", wrapped],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    let out = "", err = "";
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (err += d));
    child.on("error", (e) => resolve({ code: 2, rows: null, err: e.message }));
    child.on("close", (code) => {
      if (code !== 0) return resolve({ code, rows: null, err: err.trim() });
      try {
        resolve({ code: 0, rows: JSON.parse(out.trim() || "[]"), err: "" });
      } catch (e) {
        resolve({ code: 2, rows: null, err: `parse error: ${e.message}\nraw: ${out}` });
      }
    });
  });
}

function gitMeta() {
  const sh = (a) => {
    const r = spawnSync("git", a, { encoding: "utf8" });
    return r.status === 0 ? r.stdout.trim() : null;
  };
  return {
    sha: sh(["rev-parse", "HEAD"]),
    short_sha: sh(["rev-parse", "--short", "HEAD"]),
    branch: sh(["rev-parse", "--abbrev-ref", "HEAD"]),
  };
}

function toMarkdown(report) {
  const L = [];
  const icon = report.status === "PASS" ? "✅" : "❌";
  L.push(`# Verification Audit — ${icon} ${report.status}`);
  L.push("");
  L.push(`- **Release tag:** \`${report.tag}\``);
  L.push(`- **Environment:** \`${report.environment}\``);
  L.push(`- **Generated:** ${report.generated_at}`);
  L.push(`- **Database:** ${report.db_host}`);
  if (report.git.sha) L.push(`- **Commit:** \`${report.git.short_sha}\` (${report.git.branch})`);
  L.push(`- **Total failures:** ${report.summary.total_failures} (critical: ${report.summary.critical_failures ?? 0}, warning: ${report.summary.warning_failures ?? 0})`);
  if (report.severity_config) L.push(`- **Severity config:** \`${report.severity_config}\`${report.strict_mode ? " (strict)" : ""}`);
  if (report.schema) L.push(`- **Schema:** v${report.schema.version} (min compatible: v${report.schema.min_compatible_version}) — \`${report.schema.id}\``);
  L.push("");
  L.push(`## Check results`);
  L.push("");
  L.push(`| ID | Check | Severity | Threshold | Row limit | Status | Rows / Limit |`);
  L.push(`|----|-------|----------|----------:|----------:|:------:|-------------:|`);
  for (const c of report.checks) {
    const sev = c.severity === "warning" ? "⚠️ warning" : "🔴 critical";
    const thr = c.threshold ?? 0;
    const rl = c.row_limit ?? 0;
    let i;
    if (c.error) i = "⚠️";
    else if (c.passed && (c.row_count ?? 0) === 0) i = "✅";
    else if (c.passed) i = "🟡"; // within threshold but non-zero
    else i = c.severity === "warning" ? "⚠️" : "❌";
    const rowsDisplay = c.error ? "—" : `${c.truncated ? "≥" : ""}${c.row_count ?? c.rows.length} / ${thr}`;
    L.push(`| \`${c.id}\` | ${c.title} | ${sev} | ${thr} | ${rl || "∞"} | ${i} | ${rowsDisplay} |`);
  }
  L.push("");

  // Threshold decisions — explain every check (not just failures) for triage.
  L.push(`## Threshold decisions`);
  L.push("");
  L.push(`| ID | Outcome | Row count | Threshold | Row limit | Truncated | Reason |`);
  L.push(`|----|---------|----------:|----------:|----------:|:---------:|--------|`);
  for (const c of report.checks) {
    const td = c.threshold_decision || {};
    const trunc = td.truncated ? "yes" : "no";
    const rcDisplay = td.truncated ? `≥${td.row_count ?? c.row_count ?? 0}` : `${td.row_count ?? c.row_count ?? 0}`;
    L.push(`| \`${c.id}\` | \`${td.outcome ?? (c.error ? "error" : "?")}\` | ${rcDisplay} | ${td.threshold ?? c.threshold ?? 0} | ${(td.row_limit ?? c.row_limit ?? 0) || "∞"} | ${trunc} | ${(td.reason || c.error || "").replace(/\|/g, "\\|").replace(/\n/g, " ")} |`);
  }
  L.push("");

  const failed = report.checks.filter((c) => !c.passed);
  if (failed.length) {
    L.push(`## Failure details`);
    L.push("");
    for (const c of failed) {
      L.push(`### ❌ \`${c.id}\` — ${c.title}`);
      L.push("");
      const td = c.threshold_decision;
      if (td) {
        L.push(`- **Decision:** \`${td.outcome}\` — ${td.reason}`);
        L.push(`- **Row count:** ${td.truncated ? `≥${td.row_count}` : td.row_count} | **Threshold:** ${td.threshold} | **Row limit:** ${td.row_limit || "∞"} | **within_threshold:** \`${td.passed ? "true" : "false"}\``);
        L.push("");
      }
      if (c.error) {
        L.push("```");
        L.push(c.error);
        L.push("```");
      } else {
        L.push("```json");
        L.push(JSON.stringify(c.rows, null, 2));
        L.push("```");
      }
      L.push("");
    }
  }
  if (report.trend) {
    const t = report.trend;
    L.push(`## Trend vs previous run`);
    L.push("");
    if (!t.baseline_tag) {
      L.push(`_No prior audit found in this directory — this is the baseline run._`);
    } else {
      L.push(`Baseline: \`${t.baseline_tag}\` (${t.baseline_generated_at}) · ${t.runs_compared} prior run(s) considered.`);
      L.push("");
      L.push(`- 🔺 Regressions: **${t.summary.regressions}**${t.summary.regressed_check_ids.length ? ` (${t.summary.regressed_check_ids.map((i) => `\`${i}\``).join(", ")})` : ""}`);
      L.push(`- 🟢 Improvements: **${t.summary.improvements}**${t.summary.improved_check_ids.length ? ` (${t.summary.improved_check_ids.map((i) => `\`${i}\``).join(", ")})` : ""}`);
      L.push(`- ➖ Stable: **${t.summary.stable}** · 🆕 New: **${t.summary.new_checks}**`);
      L.push("");
      L.push(`| ID | Δ | Prior outcome → current | Prior rows → current | Δ rows |`);
      L.push(`|----|:--:|--------------------------|----------------------|-------:|`);
      for (const p of t.checks) {
        const arrow = p.delta.kind === "regression" ? "🔺" : p.delta.kind === "improvement" ? "🟢" : p.delta.kind === "new" ? "🆕" : "➖";
        const prevOut = p.baseline?.outcome ?? "—";
        const prevRc = p.baseline?.row_count ?? "—";
        const dRc = p.delta.row_count_delta;
        const dRcDisp = dRc === null ? "—" : (dRc > 0 ? `+${dRc}` : `${dRc}`);
        L.push(`| \`${p.id}\` | ${arrow} | \`${prevOut}\` → \`${p.current.outcome}\` | ${prevRc} → ${p.current.row_count}${p.current.truncated ? " (≥)" : ""} | ${dRcDisp} |`);
      }
    }
    L.push("");
  }
  L.push(`---`);
  L.push(`_Linked to deployment tag \`${report.tag}\`. Archive this file alongside the release entry in \`RELEASES.md\`._`);
  return L.join("\n");
}

// ----- Trend computation ---------------------------------------------------
// Outcome ranking — higher = worse. Used to detect regressions independent
// of pass/fail (e.g. "clean" → "within_threshold" is still a regression worth
// surfacing even though the check still passes).
const OUTCOME_RANK = {
  clean: 0,
  within_threshold: 1,
  exceeded_truncated: 2,
  exceeded: 3,
  error: 4,
};
function rankOutcome(o) {
  return OUTCOME_RANK[o] ?? 5;
}

async function loadPriorReports(outDir, currentTs, maxRuns = 5) {
  try {
    const files = await readdir(outDir);
    const candidates = files
      .filter((f) => /^verification-.*\.json$/.test(f) && f !== "verification-latest.json")
      .sort()
      .reverse(); // newest first by ts in filename
    const out = [];
    for (const f of candidates) {
      if (out.length >= maxRuns) break;
      try {
        const raw = await readFile(path.join(outDir, f), "utf8");
        const r = JSON.parse(raw);
        if (r.generated_at && r.generated_at !== currentTs) out.push(r);
      } catch { /* skip unreadable */ }
    }
    return out;
  } catch {
    return [];
  }
}

function deltaFor(curr, prev) {
  if (!prev) {
    return { kind: "new", row_count_delta: null, outcome_delta: 0, prior_outcome: null, prior_row_count: null };
  }
  const rcd = (curr.row_count ?? 0) - (prev.row_count ?? 0);
  const od = rankOutcome(curr.outcome) - rankOutcome(prev.outcome);
  let kind;
  if (od > 0 || (od === 0 && rcd > 0 && curr.outcome !== "clean")) kind = "regression";
  else if (od < 0 || (od === 0 && rcd < 0)) kind = "improvement";
  else kind = "stable";
  return {
    kind,
    row_count_delta: rcd,
    outcome_delta: od,
    prior_outcome: prev.outcome,
    prior_row_count: prev.row_count ?? 0,
  };
}

async function computeTrend(outDir, currentReport) {
  const prior = await loadPriorReports(outDir, currentReport.generated_at, 5);
  const baseline = prior[0] || null;

  const perCheck = currentReport.checks.map((c) => {
    const td = c.threshold_decision || { outcome: c.error ? "error" : "clean", row_count: c.row_count ?? 0, threshold: c.threshold ?? 0 };
    const baselineCheck = baseline?.checks?.find((x) => x.id === c.id)?.threshold_decision || null;
    // Build a compact history (oldest → newest) for plotting/triage downstream.
    const history = prior
      .slice()
      .reverse()
      .map((r) => {
        const x = r.checks?.find((y) => y.id === c.id);
        const xtd = x?.threshold_decision || null;
        return {
          tag: r.tag,
          generated_at: r.generated_at,
          outcome: xtd?.outcome ?? (x?.error ? "error" : x ? "clean" : null),
          row_count: xtd?.row_count ?? x?.row_count ?? null,
          threshold: xtd?.threshold ?? x?.threshold ?? null,
          truncated: xtd?.truncated ?? x?.truncated ?? false,
        };
      });
    return {
      id: c.id,
      current: { outcome: td.outcome, row_count: td.row_count, threshold: td.threshold, truncated: td.truncated },
      baseline: baselineCheck
        ? { outcome: baselineCheck.outcome, row_count: baselineCheck.row_count, threshold: baselineCheck.threshold, tag: baseline.tag, generated_at: baseline.generated_at }
        : null,
      delta: deltaFor(td, baselineCheck),
      history,
    };
  });

  const regressions = perCheck.filter((p) => p.delta.kind === "regression");
  const improvements = perCheck.filter((p) => p.delta.kind === "improvement");
  const newChecks = perCheck.filter((p) => p.delta.kind === "new");

  return {
    baseline_tag: baseline?.tag ?? null,
    baseline_generated_at: baseline?.generated_at ?? null,
    runs_compared: prior.length,
    summary: {
      regressions: regressions.length,
      improvements: improvements.length,
      stable: perCheck.filter((p) => p.delta.kind === "stable").length,
      new_checks: newChecks.length,
      regressed_check_ids: regressions.map((p) => p.id),
      improved_check_ids: improvements.map((p) => p.id),
    },
    checks: perCheck,
  };
}


(async () => {
  console.log(`\n🔒 Verification audit — tag ${TAG} (env: ${RESOLVED_ENV}${ENV_ARG ? `, from ${normaliseEnv(ENV_ARG) ? "explicit" : "inferred"}` : ", inferred from tag"})\n`);

  const sevCfg = await loadSeverityConfig(CONFIG_ARG);
  if (sevCfg.source) console.log(`⚙️  Severity config: ${sevCfg.source}${STRICT ? " (strict mode)" : ""}`);

  const checks = [];
  for (const def of CHECKS) {
    const severity = severityFor(sevCfg, def.id);
    const threshold = thresholdFor(sevCfg, def.id);
    const rowLimit = rowLimitFor(sevCfg, def.id);
    // We need at least `threshold + 1` rows to know whether the threshold was
    // exceeded, plus one extra to flag truncation. Effective fetch cap:
    const effectiveFetch = rowLimit > 0 ? Math.max(rowLimit, threshold + 1) : 0;
    const fetchPlusOne = effectiveFetch > 0 ? effectiveFetch + 1 : 0;
    const { code, rows, err } = await runPsqlJson(def.sql, fetchPlusOne);
    const base = { ...def, severity, threshold, row_limit: rowLimit, sql: def.sql };
    if (code !== 0) {
      console.log(`⚠️  ${def.id} [${severity}]: query error`);
      checks.push({
        ...base, passed: false, error: err, rows: [], row_count: 0,
        within_threshold: false, truncated: false,
        threshold_decision: {
          outcome: "error",
          reason: `Query failed before threshold could be evaluated: ${err?.split("\n")[0] || "unknown error"}`,
          row_count: 0, threshold, row_limit: rowLimit, fetch_cap: fetchPlusOne, truncated: false,
        },
      });
    } else {
      const fetched = rows.length;
      const truncated = fetchPlusOne > 0 && fetched >= fetchPlusOne;
      const reportedRows = truncated ? rows.slice(0, effectiveFetch) : rows;
      // row_count is what we know: exact when not truncated, otherwise a lower bound
      const rowCount = truncated ? effectiveFetch : fetched;
      // For threshold evaluation, if truncated we definitely have > threshold rows.
      const withinThreshold = !truncated && rowCount <= threshold;
      const passed = withinThreshold;
      const icon = passed
        ? rowCount === 0 ? "✅" : "🟡"
        : severity === "critical" ? "❌" : "⚠️ ";
      const tail = [
        threshold > 0 ? `threshold: ${threshold}` : null,
        rowLimit > 0 ? `limit: ${rowLimit}` : null,
        truncated ? "truncated" : null,
      ].filter(Boolean).join(", ");
      console.log(`${icon} ${def.id} [${severity}]: ${truncated ? `≥${rowCount}` : rowCount} offending row(s)${tail ? ` (${tail})` : ""}`);

      // Human-readable explanation of the pass/fail decision for triage.
      let outcome, reason;
      if (rowCount === 0) {
        outcome = "clean";
        reason = `0 offending rows ≤ threshold ${threshold} → check passes cleanly.`;
      } else if (withinThreshold) {
        outcome = "within_threshold";
        reason = `${rowCount} offending row(s) ≤ threshold ${threshold} → tolerated, check passes (severity ${severity}).`;
      } else if (truncated) {
        outcome = "exceeded_truncated";
        reason = `Fetched ${fetched} row(s) (cap ${fetchPlusOne}) → at least ${rowCount} offending row(s) > threshold ${threshold}. Result truncated by row_limit=${rowLimit}; the actual count is higher. Check fails as ${severity}.`;
      } else {
        outcome = "exceeded";
        reason = `${rowCount} offending row(s) > threshold ${threshold} → check fails as ${severity}.`;
      }

      checks.push({
        ...base, passed, error: null, rows: reportedRows,
        row_count: rowCount, within_threshold: withinThreshold, truncated,
        threshold_decision: {
          outcome, reason,
          row_count: rowCount, threshold, row_limit: rowLimit,
          fetch_cap: fetchPlusOne, fetched, truncated,
          severity, passed,
        },
      });
    }
  }

  const failed = checks.filter((c) => !c.passed);
  const criticalFailures = failed.filter((c) => c.severity === "critical");
  const warningFailures = failed.filter((c) => c.severity === "warning");
  const status = criticalFailures.length === 0 ? "PASS" : "FAIL";

  const report = {
    // ----- Schema versioning ------------------------------------------------
    // Bump `schema.version` whenever the report shape changes in a
    // backwards-incompatible way. `min_compatible_version` is the lowest
    // version a parser must understand to read this document safely.
    //
    // History:
    //   v1 — initial: { tag, status, checks: [{id, title, severity, passed, rows, error}] }
    //   v2 — added: environment, severity_config, strict_mode, summary.{critical,warning}_*,
    //                check.{threshold, row_limit, row_count, within_threshold, truncated}
    //   v3 — added: report.schema{...} block, check.threshold_decision{outcome, reason,
    //                row_count, threshold, row_limit, fetch_cap, fetched, truncated,
    //                severity, passed}
    schema: {
      id: "https://nexusflow.app/schemas/verification-audit",
      version: 3,
      min_compatible_version: 2,
      generator: "scripts/verification-audit.mjs",
      docs: "DEPLOYMENT.md#annexe-n-thresholds--annexe-o-row-limits",
      fields: {
        "checks[].threshold_decision.outcome": {
          type: "string",
          enum: ["clean", "within_threshold", "exceeded", "exceeded_truncated", "error"],
          description: "Machine-readable verdict for the check. Stable across script updates; new values may be added — clients SHOULD treat unknown values as failures unless `passed === true`.",
        },
        "checks[].threshold_decision.reason": { type: "string", description: "Human-readable explanation; format may change between versions, do not parse." },
        "checks[].threshold_decision.row_count": { type: "integer", description: "Offending rows. Lower bound when `truncated === true`." },
        "checks[].threshold_decision.threshold": { type: "integer", description: "Tolerated offending rows (>= 0). Forced to 0 in --strict." },
        "checks[].threshold_decision.row_limit": { type: "integer", description: "Configured fetch cap (0 = unlimited)." },
        "checks[].threshold_decision.fetch_cap": { type: "integer", description: "Effective LIMIT applied to the query (threshold + row_limit aware)." },
        "checks[].threshold_decision.fetched": { type: "integer", description: "Rows actually returned by psql before truncation." },
        "checks[].threshold_decision.truncated": { type: "boolean", description: "True when the query hit fetch_cap and row_count is a lower bound." },
        "checks[].threshold_decision.severity": { type: "string", enum: ["critical", "warning"] },
        "checks[].threshold_decision.passed": { type: "boolean", description: "Mirrors the parent check.passed. Convenience for clients that consume only threshold_decision." },
      },
    },
    schema_version: 3, // legacy alias for v1/v2 readers; mirrors `schema.version`
    tag: TAG,
    status,
    generated_at: new Date().toISOString(),
    db_host: (DB_URL.match(/@([^/?]+)/) || [, "unknown"])[1],
    git: gitMeta(),
    environment: RESOLVED_ENV,
    severity_config: sevCfg.source,
    strict_mode: STRICT,
    summary: {
      total_checks: checks.length,
      total_failures: failed.length,
      critical_failures: criticalFailures.length,
      warning_failures: warningFailures.length,
      failing_check_ids: failed.map((c) => c.id),
      critical_check_ids: criticalFailures.map((c) => c.id),
      warning_check_ids: warningFailures.map((c) => c.id),
    },
    checks,
  };

  // Resolve output dir (needed early so we can scan prior reports for trends)
  let outDir = OUT_ARG;
  if (!outDir) {
    try {
      await stat("/mnt/documents");
      outDir = "/mnt/documents/verification-audits";
    } catch {
      outDir = "./audits";
    }
  }
  await mkdir(outDir, { recursive: true });

  // ----- Trend summary ------------------------------------------------------
  // Compare this run's threshold_decision outcomes against previous runs in
  // the same output dir to surface regressions (rows ↑, outcome worsened) and
  // improvements (rows ↓, outcome cleared) per check.
  report.trend = await computeTrend(outDir, report);

  const ts = report.generated_at.replace(/[:.]/g, "-");
  const baseName = `verification-${SAFE_TAG}-${ts}`;
  const jsonPath = path.join(outDir, `${baseName}.json`);
  const mdPath = path.join(outDir, `${baseName}.md`);
  const latestPath = path.join(outDir, "verification-latest.json");

  await writeFile(jsonPath, JSON.stringify(report, null, 2), "utf8");
  await writeFile(mdPath, toMarkdown(report), "utf8");
  await copyFile(jsonPath, latestPath);

  console.log(`\n📦 Artifacts written:`);
  console.log(`   • ${jsonPath}`);
  console.log(`   • ${mdPath}`);
  console.log(`   • ${latestPath}  (latest copy)`);
  console.log(
    `\nResult: ${status === "PASS"
      ? `✅ PASS${warningFailures.length ? ` (${warningFailures.length} warning(s))` : ""}`
      : `❌ FAIL — ${criticalFailures.length} critical, ${warningFailures.length} warning`}\n`
  );

  process.exit(status === "PASS" ? 0 : 1);
})();
