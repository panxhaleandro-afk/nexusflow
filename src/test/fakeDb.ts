export type Row = Record<string, any>;
/** Tables in memory, with the unique keys the database enforces. */
export function fakeDb(tables: Record<string, Row[]>, limit = 100, rpcs: Record<string, (args: Row) => unknown> = {}) {
  const unique: Record<string, string[]> = { client_correspondence: ["request_id"], email_senders: ["owner_id", "domain"] };
  let used = 0;
  return {
    tables,
    rpc: async (name: string, args: Row) => ({ data: rpcs[name] ? rpcs[name](args) : ++used <= limit, error: null }),
    storage: { from: () => ({ download: async () => ({ data: new Blob(["%PDF"]), error: null }) }) },
    from: (name: string) => {
      const rows = (tables[name] ??= []);
      const tests: ((r: Row) => boolean)[] = [];
      let act: () => { data: any; error: any } = () => ({ data: rows.filter((r) => tests.every((t) => t(r))).map((r) => ({ ...r })), error: null });
      const one = async () => { const r = act(); return { data: Array.isArray(r.data) ? r.data[0] ?? null : r.data, error: r.error }; };
      const q: any = {
        select: () => q, limit: () => q, order: () => q,
        range: (from: number, to: number) => { const all = act; act = () => { const r = all(); return { ...r, data: r.data.slice(from, to + 1) }; }; return q; },
        eq: (c: string, v: unknown) => (tests.push((r) => r[c] === v), q),
        in: (c: string, v: unknown[]) => (tests.push((r) => v.includes(r[c])), q),
        insert: (v: Row) => {
          act = () => {
            if (unique[name]?.some((k) => v[k] != null && rows.some((r) => r[k] === v[k]))) return { data: null, error: { code: "23505", message: "duplicate" } };
            const row = { id: `00000000-0000-4000-8000-${String(rows.length + 1).padStart(12, "0")}`, error: null, provider_id: null, ...v };
            rows.push(row);
            return { data: [{ ...row }], error: null };
          };
          return q;
        },
        update: (v: Row) => { act = () => { const hit = rows.filter((r) => tests.every((t) => t(r))); hit.forEach((r) => Object.assign(r, v)); return { data: hit.map((r) => ({ ...r })), error: null }; }; return q; },
        delete: () => { act = () => { tables[name] = rows.filter((r) => !tests.every((t) => t(r))); return { data: [], error: null }; }; return q; },
        single: one, maybeSingle: one,
        then: (ok: any, no: any) => Promise.resolve().then(() => act()).then(ok, no),
      };
      return q;
    },
  };
}
