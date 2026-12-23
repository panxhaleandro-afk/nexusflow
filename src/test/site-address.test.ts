import { describe, it, expect } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const files = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return path === join("src", "test") ? [] : files(path);
    return /\.(tsx?|html|txt|xml|json|toml)$/.test(entry.name) ? [path] : [];
  });

describe("site address", () => {
  // nexusflow.be is not ours: links to it break and its mailboxes do not exist.
  it("never points to a domain we do not own", () => {
    const wrong = ["index.html", ...["public", "src", "supabase"].flatMap(files)]
      .filter((path) => /nexusflow\.be\b/.test(readFileSync(path, "utf8")));
    expect(wrong).toEqual([]);
  });

  it("gives search engines the address of the live site", () => {
    const site = "https://nexusflow.b-entelechy.eu";
    expect(readFileSync("index.html", "utf8")).toContain(`<link rel="canonical" href="${site}/" />`);
    expect(readFileSync("public/robots.txt", "utf8")).toContain(`Sitemap: ${site}/sitemap.xml`);
    const pages = readFileSync("public/sitemap.xml", "utf8").match(/<loc>[^<]*/g) ?? [];
    expect(pages.length).toBeGreaterThan(0);
    expect(pages.every((loc) => loc.startsWith(`<loc>${site}/`))).toBe(true);
  });
});
