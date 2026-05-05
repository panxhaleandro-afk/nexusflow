#!/usr/bin/env node
/**
 * audit-index — maintains a deployment-tagged index that links each
 * verification-audit artifact (JSON + Markdown produced by
 * scripts/verification-audit.mjs) to its corresponding release entry
 * in RELEASES.md.
 *
 * Behaviour:
 *   1. Scans the audit output directory (default: /mnt/documents/verification-audits
 *      or ./audits) for files matching `verification-<TAG>-<TS>.json`.
 *   2. Reads each JSON to recover tag, status, generated_at, summary, git sha.
 *   3. Writes/updates two artifacts in the same directory:
 *        - audit-index.json   → machine-readable, grouped by tag (newest run wins)
 *        - audit-index.md     → human table linking JSON + MD files per tag
 *   4. Updates RELEASES.md at the repo root:
 *        - Ensures a top-level "## <tag>" section exists for every audited tag
 *          (creates a stub if missing).
 *        - Inserts/refreshes a "### 🔒 Verification audit" block in that
 *          section with status, timestamp, failing checks, and links to the
 *          JSON + Markdown artifacts.
 *
 * Usage:
 *   node scripts/audit-index.mjs
 *   node scripts/audit-index.mjs --dir ./audits --releases ./RELEASES.md
 *   node scripts/audit-index.mjs --no-releases    # skip RELEASES.md update
 *
 * Exit codes:
 *   0 → index written successfully
 *   1 → no audit artifacts found
 *   2 → I/O error
 */

import { readdir, readFile, writeFile, mkdir, stat } from "node:fs/promises";
import path from "node:path";

const args = process.argv.slice(2);
const getArg = (k, d) => {
  const i = args.indexOf(k);
  return i >= 0 ? args[i + 1] : d;
};
const hasFlag = (k) => args.includes(k);

const DIR_ARG = getArg("--dir", null);
const RELEASES_PATH = path.resolve(getArg("--releases", "RELEASES.md"));
const SKIP_RELEASES = hasFlag("--no-releases");

async function resolveDir() {
  if (DIR_ARG) return path.resolve(DIR_ARG);
  try {
    await stat("/mnt/documents/verification-audits");
    return "/mnt/documents/verification-audits";
  } catch {
    return path.resolve("./audits");
  }
}

const FILE_RE = /^verification-(.+)-(\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}-\d{3}Z)\.json$/;

async function loadArtifacts(dir) {
  let entries;
  try {
    entries = await readdir(dir);
  } catch {
    return [];
  }
  const out = [];
  for (const name of entries) {
    const m = name.match(FILE_RE);
    if (!m) continue;
    const jsonPath = path.join(dir, name);
    const mdPath = jsonPath.replace(/\.json$/, ".md");
    let report;
    try {
      report = JSON.parse(await readFile(jsonPath, "utf8"));
    } catch {
      continue;
    }
    out.push({
      tag: report.tag || m[1],
      generated_at: report.generated_at,
      status: report.status,
      summary: report.summary || {},
      git: report.git || {},
      json_file: name,
      md_file: name.replace(/\.json$/, ".md"),
      json_path: jsonPath,
      md_path: mdPath,
    });
  }
  return out;
}

function groupByTag(artifacts) {
  const byTag = new Map();
  for (const a of artifacts) {
    if (!byTag.has(a.tag)) byTag.set(a.tag, []);
    byTag.get(a.tag).push(a);
  }
  for (const list of byTag.values()) {
    list.sort((x, y) => (y.generated_at || "").localeCompare(x.generated_at || ""));
  }
  // Sort tags by latest run desc
  return [...byTag.entries()].sort(
    (a, b) => (b[1][0].generated_at || "").localeCompare(a[1][0].generated_at || "")
  );
}

function relFromReleases(filePath) {
  return path.relative(path.dirname(RELEASES_PATH), filePath).replaceAll("\\", "/");
}

function buildIndexJson(grouped) {
  return {
    schema_version: 1,
    generated_at: new Date().toISOString(),
    tags: grouped.map(([tag, runs]) => ({
      tag,
      latest: runs[0],
      runs,
    })),
  };
}

function buildIndexMarkdown(grouped) {
  const L = [];
  L.push(`# Verification audit index`);
  L.push("");
  L.push(`_Generated: ${new Date().toISOString()}_`);
  L.push("");
  L.push(`Each release tag links to its latest verification audit artifacts and all historical runs.`);
  L.push("");
  L.push(`| Tag | Status | Generated | Failures | JSON | Markdown |`);
  L.push(`|-----|:------:|-----------|---------:|------|----------|`);
  for (const [tag, runs] of grouped) {
    const r = runs[0];
    const icon = r.status === "PASS" ? "✅" : "❌";
    L.push(
      `| \`${tag}\` | ${icon} ${r.status} | ${r.generated_at} | ${r.summary.total_failures ?? 0} | [JSON](./${r.json_file}) | [MD](./${r.md_file}) |`
    );
  }
  L.push("");
  L.push(`## Historical runs`);
  L.push("");
  for (const [tag, runs] of grouped) {
    L.push(`### \`${tag}\``);
    L.push("");
    for (const r of runs) {
      const icon = r.status === "PASS" ? "✅" : "❌";
      L.push(
        `- ${icon} ${r.generated_at} — failures: ${r.summary.total_failures ?? 0} — [JSON](./${r.json_file}) · [MD](./${r.md_file})`
      );
    }
    L.push("");
  }
  return L.join("\n");
}

const AUDIT_BLOCK_START = "<!-- audit:start -->";
const AUDIT_BLOCK_END = "<!-- audit:end -->";

function renderAuditBlock(run) {
  const icon = run.status === "PASS" ? "✅" : "❌";
  const failing = (run.summary.failing_check_ids || []).join(", ") || "—";
  const jsonLink = relFromReleases(run.json_path);
  const mdLink = relFromReleases(run.md_path);
  return [
    AUDIT_BLOCK_START,
    `### 🔒 Verification audit — ${icon} ${run.status}`,
    ``,
    `- **Generated:** ${run.generated_at}`,
    `- **Total checks:** ${run.summary.total_checks ?? "?"}`,
    `- **Failures:** ${run.summary.total_failures ?? 0}`,
    `- **Failing checks:** ${failing}`,
    run.git?.short_sha ? `- **Commit:** \`${run.git.short_sha}\` (${run.git.branch ?? "?"})` : null,
    `- **Artifacts:**`,
    `  - [JSON report](${jsonLink})`,
    `  - [Markdown summary](${mdLink})`,
    AUDIT_BLOCK_END,
  ]
    .filter(Boolean)
    .join("\n");
}

async function readReleasesOrInit() {
  try {
    return await readFile(RELEASES_PATH, "utf8");
  } catch {
    return `# Releases\n\nThis file tracks every deployment tag and links to its automated verification audit.\n`;
  }
}

function upsertReleaseSection(content, tag, block) {
  const headerRe = new RegExp(`^##\\s+\\Q${tag}\\E\\s*$`, "m")
    // JS doesn't support \Q...\E — emulate by escaping manually:
    ;
  const escTag = tag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const sectionStart = new RegExp(`^##\\s+${escTag}\\s*$`, "m");
  const m = sectionStart.exec(content);
  if (!m) {
    // Append new section at end
    const stub = `\n## ${tag}\n\n_No manual notes yet for this release._\n\n${block}\n`;
    return content.endsWith("\n") ? content + stub : content + "\n" + stub;
  }
  // Find next "## " or EOF
  const after = content.slice(m.index + m[0].length);
  const nextRel = after.search(/^##\s+/m);
  const sectionEnd = nextRel === -1 ? content.length : m.index + m[0].length + nextRel;
  const section = content.slice(m.index, sectionEnd);

  const blockRe = new RegExp(`${AUDIT_BLOCK_START}[\\s\\S]*?${AUDIT_BLOCK_END}\\n?`);
  let newSection;
  if (blockRe.test(section)) {
    newSection = section.replace(blockRe, block + "\n");
  } else {
    const trimmed = section.replace(/\s+$/, "");
    newSection = trimmed + "\n\n" + block + "\n\n";
  }
  return content.slice(0, m.index) + newSection + content.slice(sectionEnd);
}

(async () => {
  const dir = await resolveDir();
  console.log(`📂 Scanning ${dir}`);
  const artifacts = await loadArtifacts(dir);
  if (artifacts.length === 0) {
    console.error(`❌ No verification-audit artifacts found in ${dir}`);
    process.exit(1);
  }
  console.log(`   found ${artifacts.length} artifact(s)`);

  const grouped = groupByTag(artifacts);

  await mkdir(dir, { recursive: true });
  const indexJsonPath = path.join(dir, "audit-index.json");
  const indexMdPath = path.join(dir, "audit-index.md");
  await writeFile(indexJsonPath, JSON.stringify(buildIndexJson(grouped), null, 2), "utf8");
  await writeFile(indexMdPath, buildIndexMarkdown(grouped), "utf8");
  console.log(`📝 Wrote ${indexJsonPath}`);
  console.log(`📝 Wrote ${indexMdPath}`);

  if (SKIP_RELEASES) {
    console.log(`⏭  --no-releases: skipping RELEASES.md update`);
    process.exit(0);
  }

  let releases = await readReleasesOrInit();
  for (const [tag, runs] of grouped) {
    const block = renderAuditBlock(runs[0]);
    releases = upsertReleaseSection(releases, tag, block);
  }
  await writeFile(RELEASES_PATH, releases, "utf8");
  console.log(`📌 Updated ${RELEASES_PATH} (${grouped.length} tag section(s))`);

  process.exit(0);
})().catch((e) => {
  console.error(`❌ ${e.message}`);
  process.exit(2);
});
