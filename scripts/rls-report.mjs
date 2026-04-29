#!/usr/bin/env node
/**
 * RLS / Policies report — generates a human-readable snapshot of the
 * security posture of every public table after a migration run.
 *
 * Outputs (default to /mnt/documents/ when present, else ./reports/):
 *   - rls-report-<timestamp>.md
 *   - rls-report-<timestamp>.html
 *
 * Usage:
 *   node scripts/rls-report.mjs
 *   node scripts/rls-report.mjs --out ./reports
 *   node scripts/rls-report.mjs --format md     # markdown only
 *   node scripts/rls-report.mjs --format html   # html only
 *
 * Requires SUPABASE_DB_URL in the environment.
 *
 * Exit codes:
 *   0  → report generated successfully
 *   1  → query failure
 *   2  → missing SUPABASE_DB_URL
 */

import { spawn } from "node:child_process";
import { mkdir, writeFile, stat } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const getArg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const FORMAT = getArg("--format", "both"); // md | html | both
const OUT_ARG = getArg("--out", null);

const DB_URL = process.env.SUPABASE_DB_URL;
if (!DB_URL) {
  console.error("❌ SUPABASE_DB_URL not set");
  process.exit(2);
}

// ----- SQL ------------------------------------------------------------------
const SQL = `
WITH tables AS (
  SELECT c.relname AS table_name, c.relrowsecurity AS rls_enabled
  FROM pg_class c
  JOIN pg_namespace n ON n.oid = c.relnamespace
  WHERE n.nspname = 'public' AND c.relkind = 'r'
),
policies AS (
  SELECT tablename, policyname, cmd, roles::text AS roles,
         coalesce(qual,'') AS qual, coalesce(with_check,'') AS with_check
  FROM pg_policies WHERE schemaname = 'public'
)
SELECT
  t.table_name,
  t.rls_enabled,
  coalesce(json_agg(json_build_object(
    'name', p.policyname,
    'cmd',  p.cmd,
    'roles', p.roles,
    'qual', p.qual,
    'with_check', p.with_check
  ) ORDER BY p.policyname) FILTER (WHERE p.policyname IS NOT NULL), '[]') AS policies
FROM tables t
LEFT JOIN policies p ON p.tablename = t.table_name
GROUP BY t.table_name, t.rls_enabled
ORDER BY t.table_name;
`;

function runPsql(sql) {
  return new Promise((resolve) => {
    const child = spawn(
      "psql",
      [DB_URL, "-X", "-q", "-A", "-t", "-F", "\u0001", "-v", "ON_ERROR_STOP=1", "-c", sql],
      { stdio: ["ignore", "pipe", "pipe"] }
    );
    let stdout = "", stderr = "";
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e) => resolve({ code: 1, stdout, stderr: e.message }));
    child.on("close", (code) => resolve({ code: code ?? 1, stdout, stderr }));
  });
}

// ----- Format helpers -------------------------------------------------------
const SENSITIVE = new Set([
  "clients","invoices","invoice_lines","credit_notes","credit_note_lines","expenses",
  "time_entries","kyc_documents","aml_assessments","ubo_records","audit_log",
  "client_compliance","gdpr_data_requests","subscriptions","user_roles",
  "company_profiles","contact_persons","client_mandates","client_acceptance",
  "client_correspondence","client_notes","documents","tasks","deadlines",
  "purchase_orders","purchase_order_lines","suppliers","email_templates",
  "invoice_reminders","pdf_parse_jobs","tags","client_tags","obligation_types",
  "profiles","app_settings","contact_messages",
]);

function classify(t) {
  if (!t.rls_enabled) return { level: "fail", label: "RLS DISABLED" };
  if (t.policies.length === 0 && SENSITIVE.has(t.table_name))
    return { level: "fail", label: "RLS on, no policy" };
  if (t.policies.length === 0) return { level: "warn", label: "RLS on, no policy" };
  // Detect dangerous patterns
  const leak = t.policies.some((p) =>
    /\b(anon|public)\b/.test(p.roles) && p.cmd !== "SELECT" && SENSITIVE.has(t.table_name)
  );
  if (leak) return { level: "fail", label: "Anon write exposure" };
  const perm = t.policies.some((p) => p.qual === "true" && SENSITIVE.has(t.table_name));
  if (perm) return { level: "warn", label: "USING true policy" };
  return { level: "ok", label: "OK" };
}

function toMarkdown(rows, meta) {
  const summary = { ok: 0, warn: 0, fail: 0 };
  rows.forEach((r) => summary[classify(r).level]++);

  const lines = [];
  lines.push(`# RLS & Policies Report`);
  lines.push("");
  lines.push(`- **Generated:** ${meta.generatedAt}`);
  lines.push(`- **Database:** ${meta.dbHost}`);
  lines.push(`- **Tables scanned:** ${rows.length}`);
  lines.push(`- **Summary:** ✅ ${summary.ok} · ⚠️ ${summary.warn} · ❌ ${summary.fail}`);
  lines.push("");
  lines.push(`## Overview`);
  lines.push("");
  lines.push(`| Table | RLS | Policies | Status |`);
  lines.push(`|-------|:---:|:--------:|--------|`);
  for (const r of rows) {
    const c = classify(r);
    const icon = { ok: "✅", warn: "⚠️", fail: "❌" }[c.level];
    lines.push(
      `| \`${r.table_name}\` | ${r.rls_enabled ? "✅" : "❌"} | ${r.policies.length} | ${icon} ${c.label} |`
    );
  }
  lines.push("");
  lines.push(`## Policy details`);
  lines.push("");
  for (const r of rows) {
    if (r.policies.length === 0) continue;
    lines.push(`### \`${r.table_name}\``);
    lines.push("");
    lines.push(`| Policy | Cmd | Roles | USING | WITH CHECK |`);
    lines.push(`|--------|-----|-------|-------|-----------|`);
    for (const p of r.policies) {
      const trunc = (s) => (s ? (s.length > 60 ? s.slice(0, 57) + "…" : s) : "—");
      lines.push(
        `| ${p.name} | ${p.cmd} | ${p.roles} | \`${trunc(p.qual)}\` | \`${trunc(p.with_check)}\` |`
      );
    }
    lines.push("");
  }
  return lines.join("\n");
}

function toHtml(rows, meta) {
  const summary = { ok: 0, warn: 0, fail: 0 };
  rows.forEach((r) => summary[classify(r).level]++);
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const badge = (lvl, label) => `<span class="b b-${lvl}">${esc(label)}</span>`;

  const overview = rows
    .map((r) => {
      const c = classify(r);
      return `<tr class="row-${c.level}">
        <td><code>${esc(r.table_name)}</code></td>
        <td class="c">${r.rls_enabled ? "✅" : "❌"}</td>
        <td class="c">${r.policies.length}</td>
        <td>${badge(c.level, c.label)}</td>
      </tr>`;
    })
    .join("");

  const details = rows
    .filter((r) => r.policies.length)
    .map((r) => {
      const trs = r.policies
        .map(
          (p) => `<tr>
            <td>${esc(p.name)}</td>
            <td>${esc(p.cmd)}</td>
            <td><code>${esc(p.roles)}</code></td>
            <td><code>${esc(p.qual || "—")}</code></td>
            <td><code>${esc(p.with_check || "—")}</code></td>
          </tr>`
        )
        .join("");
      return `<h3><code>${esc(r.table_name)}</code></h3>
        <table class="t">
          <thead><tr><th>Policy</th><th>Cmd</th><th>Roles</th><th>USING</th><th>WITH CHECK</th></tr></thead>
          <tbody>${trs}</tbody>
        </table>`;
    })
    .join("");

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>RLS Report — ${esc(meta.generatedAt)}</title>
<style>
  body{font-family:-apple-system,Segoe UI,Roboto,sans-serif;max-width:1100px;margin:2rem auto;padding:0 1rem;color:#1e293b}
  h1{margin-bottom:.25rem} .meta{color:#64748b;margin-bottom:1.5rem}
  .summary{display:flex;gap:1rem;margin:1rem 0 2rem}
  .card{padding:.75rem 1.25rem;border-radius:8px;border:1px solid #e2e8f0;flex:1;text-align:center}
  .card.ok{background:#ecfdf5;border-color:#a7f3d0} .card.warn{background:#fffbeb;border-color:#fde68a}
  .card.fail{background:#fef2f2;border-color:#fecaca}
  .card .n{font-size:1.75rem;font-weight:700;display:block}
  table.t{border-collapse:collapse;width:100%;margin:.5rem 0 1.5rem;font-size:.9rem}
  table.t th,table.t td{border:1px solid #e2e8f0;padding:.45rem .6rem;text-align:left;vertical-align:top}
  table.t th{background:#f8fafc} td.c{text-align:center}
  tr.row-fail{background:#fef2f2} tr.row-warn{background:#fffbeb}
  code{background:#f1f5f9;padding:1px 4px;border-radius:3px;font-size:.85em}
  .b{display:inline-block;padding:.15rem .5rem;border-radius:999px;font-size:.78rem;font-weight:600}
  .b-ok{background:#d1fae5;color:#065f46} .b-warn{background:#fef3c7;color:#92400e}
  .b-fail{background:#fee2e2;color:#991b1b}
  h3{margin-top:1.5rem}
</style></head><body>
<h1>RLS &amp; Policies Report</h1>
<div class="meta">Generated ${esc(meta.generatedAt)} · DB <code>${esc(meta.dbHost)}</code> · ${rows.length} tables</div>
<div class="summary">
  <div class="card ok"><span class="n">${summary.ok}</span>OK</div>
  <div class="card warn"><span class="n">${summary.warn}</span>Warnings</div>
  <div class="card fail"><span class="n">${summary.fail}</span>Failures</div>
</div>
<h2>Overview</h2>
<table class="t"><thead><tr><th>Table</th><th>RLS</th><th>Policies</th><th>Status</th></tr></thead>
<tbody>${overview}</tbody></table>
<h2>Policy details</h2>
${details}
</body></html>`;
}

// ----- Main -----------------------------------------------------------------
(async () => {
  const { code, stdout, stderr } = await runPsql(SQL);
  if (code !== 0) {
    console.error("❌ Query failed:\n" + stderr);
    process.exit(1);
  }

  const rows = stdout
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const [table_name, rls, policies] = line.split("\u0001");
      return {
        table_name,
        rls_enabled: rls === "t",
        policies: JSON.parse(policies || "[]"),
      };
    });

  const meta = {
    generatedAt: new Date().toISOString(),
    dbHost: (DB_URL.match(/@([^/?]+)/) || [, "unknown"])[1],
  };

  // Resolve output dir: prefer /mnt/documents (sandbox) when it exists
  let outDir = OUT_ARG;
  if (!outDir) {
    try {
      await stat("/mnt/documents");
      outDir = "/mnt/documents";
    } catch {
      outDir = "./reports";
    }
  }
  await mkdir(outDir, { recursive: true });

  const ts = meta.generatedAt.replace(/[:.]/g, "-");
  const written = [];

  if (FORMAT === "md" || FORMAT === "both") {
    const f = path.join(outDir, `rls-report-${ts}.md`);
    await writeFile(f, toMarkdown(rows, meta), "utf8");
    written.push(f);
  }
  if (FORMAT === "html" || FORMAT === "both") {
    const f = path.join(outDir, `rls-report-${ts}.html`);
    await writeFile(f, toHtml(rows, meta), "utf8");
    written.push(f);
  }

  console.log(`✅ Generated ${written.length} report(s):`);
  written.forEach((f) => console.log(`   • ${f}`));
})();
