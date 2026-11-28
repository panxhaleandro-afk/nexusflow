// @vitest-environment node
import { describe, it, expect } from "vitest";
import * as XLSX from "xlsx";
import { autoMapping, matchClient, parseCsv, parseDate, parseDuration, parseNumber, previewRows, readSource, text } from "@/lib/adminpulse/import";

const options = { headerRow: 1, unit: "hours" as const, hash: "abc", sheet: "CSV", clients: [{ id: "client1", company_name: "Client exemple", vat_number: "BE0123456789" }], update: false };
describe("AdminPulse file import", () => {
  it("CSV handles quotes, semicolons and embedded newlines", () => {
    expect(parseCsv('Nom;Note\r\n"Client; exemple";"Première ligne\nDeuxième ligne"')).toEqual([["Nom", "Note"], ["Client; exemple", "Première ligne\nDeuxième ligne"]]);
  });
  it("rejects malformed CSV rather than importing a partial parse", () => {
    expect(() => parseCsv('Nom;Note\nClient;"inachevée')).toThrow("CSV invalide");
  });
  it("retains formatted identifiers including leading zeros", () => {
    expect(text({ t: "n", v: 123, w: "00123" })).toBe("00123");
    expect(parseNumber({ t: "n", v: 1200.5, w: "1 200,50 €" })).toBe(1200.5);
  });
  it("maps duplicate headings by position", () => {
    const rows = previewRows([["Nom", "Nom"], ["Autre", "Client exemple"]], { company_name: 1 }, "clients", options);
    expect(rows[0].values.company_name).toBe("Client exemple");
    expect(rows[0].action).toBe("Conserver");
  });
  it("recognizes French and Dutch headings", () => {
    expect(autoMapping(["Naam", "Ondernemingsnummer", "E-mail"], "clients")).toEqual({ company_name: 0, company_number: 1, email: 2 });
  });
  it("finds existing Belgian clients despite punctuation and BE prefix", () => {
    expect(matchClient({ company_number: "0123.456.789" }, options.clients).map(c => c.id)).toEqual(["client1"]);
  });
  it("normalizes Belgian identifiers and imports optional client fields", () => {
    const [row] = previewRows([["Nom", "TVA", "Mois", "NACE"], ["Test", "0123.456.789", "6", "69.20;70.22"]], { company_name: 0, vat_number: 1, ago_month: 2, nace_codes: 3 }, "clients", options);
    expect(row.values).toMatchObject({ vat_number: "BE0123456789", ago_month: "6", nace_codes: ["69.20", "70.22"] });
    expect(row.action).toBe("Conserver");
  });
  it("parses decimal hours, minutes, clocks and Excel fractions", () => {
    expect(parseDuration("1,5", "hours")).toBe(90);
    expect(parseDuration("90", "minutes")).toBe(90);
    expect(parseDuration("01:30", "hours")).toBe(90);
    expect(parseDuration({ t: "n", v: 0.0625, w: "1:30" }, "excel")).toBe(90);
    expect(() => parseDuration("1:99", "hours")).toThrow();
  });
  it("validates original dates and Excel serial dates", () => {
    expect(parseDate("28/11/2026")).toBe("2026-11-28");
    expect(parseDate({ t: "n", v: 46354, w: "28/11/2026" })).toBe("2026-11-28");
    expect(() => parseDate("31/02/2026")).toThrow("Date invalide");
  });
  it("preserves invoiced history and leaves imported hours unapproved", () => {
    const [row] = previewRows([["Client", "Date", "Durée", "Facturé"], ["Client exemple", "28/11/2026", "1,5", "oui"]], { company_name: 0, date: 1, duration: 2, invoiced: 3 }, "time", options);
    expect(row.errors).toEqual([]);
    expect(row.values).toMatchObject({ client_id: "client1", date: "2026-11-28", duration_minutes: 90, invoiced: true, approval_status: "draft", billable: true });
  });
  it("rejects unknown billed statuses to avoid accidental rebilling", () => {
    const [row] = previewRows([["Client", "Date", "Durée", "Facturé"], ["Client exemple", "28/11/2026", "1", "peut-être"]], { company_name: 0, date: 1, duration: 2, invoiced: 3 }, "time", options);
    expect(row.errors.some(e => e.includes("oui/non inconnue"))).toBe(true);
  });
  it("recomputes results when column mapping changes", () => {
    const grid = [["Nom", "Email"], ["Test", "invalid"]];
    expect(previewRows(grid, { company_name: 0, email: 1 }, "clients", options)[0].errors).toContain("E-mail invalide");
    expect(previewRows(grid, { company_name: 0 }, "clients", options)[0].errors).toEqual([]);
  });
  it("points errors to original rows and counts the entire input", () => {
    const grid = [["Rapport"], ["Client", "Date", "Durée"], ...Array.from({ length: 61 }, () => ["Absent", "28/11/2026", "1"])];
    const rows = previewRows(grid, { company_name: 0, date: 1, duration: 2 }, "time", { ...options, headerRow: 2 });
    expect(rows).toHaveLength(61);
    expect(rows[0].record).toBe(3);
    expect(rows[60].record).toBe(63);
    expect(rows[0].errors).toContain("Client introuvable : importez d’abord sa fiche client");
  });
  it("matches imported client IDs and uses stable source IDs for retries", () => {
    const grid = [["ID", "Client", "Note"], ["note-1", "AP123", "Note historique"]];
    const [row] = previewRows(grid, { source_id: 0, client_ref: 1, content: 2 }, "history", { ...options, sourceClients: { AP123: "client1" } });
    expect(row.values.client_id).toBe("client1");
    expect(row.source_key).toBe("history:id:note-1");
    expect(row.errors).toEqual([]);
  });
  it("duplicate source IDs are rejected in the preview", () => {
    const rows = previewRows([["ID", "Nom"], ["1", "A"], ["1", "B"]], { source_id: 0, company_name: 1 }, "clients", options);
    expect(rows[1].errors).toContain("Identifiant AdminPulse répété dans ce fichier");
  });
  it("file-and-row keys allow identical legitimate records without duplicates on retry", () => {
    const grid = [["Nom"], ["A"], ["A"]];
    const a = previewRows(grid, { company_name: 0 }, "clients", options);
    const b = previewRows(grid, { company_name: 0 }, "clients", options);
    expect(a[0].source_key).toBe(b[0].source_key);
    expect(a[0].source_key).not.toBe(a[1].source_key);
  });
  it("reads real XLSX sheets and fills blank positions", async () => {
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, XLSX.utils.aoa_to_sheet([["Nom", "Code", "Email"], ["Test", "00123"]]), "Clients");
    const buffer = XLSX.write(book, { type: "array", bookType: "xlsx" });
    const source = await readSource({ name: "test.xlsx", size: buffer.byteLength, arrayBuffer: async () => buffer } as File);
    expect(text(source.sheets.Clients[1][1])).toBe("00123");
    expect(source.sheets.Clients[1][2]).toBeNull();
    expect(source.hash).toHaveLength(64);
  });
  it("explicitly rejects oversized uploads", async () => {
    await expect(readSource({ size: 10 * 1024 * 1024 + 1, name: "test.xlsx" } as File)).rejects.toThrow("10 Mo");
  });
  it("reads legacy Excel CSV encodings without losing accents", async () => {
    const utf16 = new Uint8Array([255, 254, ...Array.from("Nom\nÉlodie", c => [c.charCodeAt(0), 0]).flat()]);
    const source = await readSource({ name: "utf16.csv", size: utf16.length, arrayBuffer: async () => utf16.buffer } as File);
    expect(source.sheets.CSV[1][0]).toBe("Élodie");
    const windows = new Uint8Array([78, 111, 109, 10, 201, 108, 111, 100, 105, 101]);
    const legacy = await readSource({ name: "ansi.csv", size: windows.length, arrayBuffer: async () => windows.buffer } as File);
    expect(legacy.sheets.CSV[1][0]).toBe("Élodie");
  });
});