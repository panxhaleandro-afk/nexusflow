// @vitest-environment node
import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const { entries } = JSON.parse(readFileSync("drizzle/migrations/meta/_journal.json", "utf8")) as { entries: { when: number; tag: string }[] };

// The migrator silently skips every migration dated before the last one it applied.
it("migrations are dated in order and not in the future", () => {
  entries.forEach((e, i) => {
    expect(e.when, `${e.tag} is older than the migration before it`).toBeGreaterThan(entries[i - 1]?.when ?? 0);
    expect(e.when, `${e.tag} is dated in the future, so the next ones would be skipped`).toBeLessThanOrEqual(Date.now());
  });
});
