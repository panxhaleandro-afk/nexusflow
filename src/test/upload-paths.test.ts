// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { safeFileName, userStoragePath } from "@/lib/storagePath";

describe("storage paths", () => {
  it.each([["reçu-hôtel.pdf", "recu-hotel.pdf"], ["Note de frais (1).PDF", "Note_de_frais__1_.PDF"], ["œuvre €.png", "_uvre__.png"], ["../../x.pdf", ".._.._x.pdf"]])("cleans %s", (name, expected) => {
    expect(safeFileName(name)).toBe(expected);
  });
  it("starts with the signed-in user, as the storage rules require", () => {
    expect(userStoragePath("me", "client", "vat", "é.pdf")).toBe("me/client/vat/e.pdf");
  });
  it("no upload path starts with a client or contains a raw file name", () => {
    const files = (readdirSync("src", { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !f.includes("test"));
    const bad = files.flatMap((f) => [...readFileSync(join("src", f), "utf8").matchAll(/^.*[pP]ath = `(\$\{client\.id\}|\$\{clientId\}|[^`]*\$\{(file|f)\.name\}).*$/gm)].map((m) => `${f}: ${m[0].trim()}`));
    expect(bad).toEqual([]);
  });
});
