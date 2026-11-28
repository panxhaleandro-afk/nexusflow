// @vitest-environment node
import { describe, it, expect } from "vitest";
import { isFlatFeeDue } from "../../supabase/functions/_shared/flatFees";

const base = { start_date: "2026-01-01", active: true, end_date: null, last_billed_period: null };

describe("forfaits contractuels", () => {
  it("un forfait mensuel est dû chaque mois", () => {
    expect(isFlatFeeDue({ ...base, frequency: "monthly" }, "2026-05")).toBe(true);
  });
  it("un forfait trimestriel n'est dû qu'en fin de trimestre", () => {
    expect(isFlatFeeDue({ ...base, frequency: "quarterly" }, "2026-05")).toBe(false);
    expect(isFlatFeeDue({ ...base, frequency: "quarterly" }, "2026-06")).toBe(true);
  });
  it("un forfait annuel est dû le mois précédant l'anniversaire", () => {
    const fee = { ...base, frequency: "yearly", start_date: "2026-04-01" };
    expect(isFlatFeeDue(fee, "2027-03")).toBe(true);
    expect(isFlatFeeDue(fee, "2026-12")).toBe(false);
  });
  it("jamais facturé deux fois pour la même période", () => {
    expect(isFlatFeeDue({ ...base, frequency: "monthly", last_billed_period: "2026-05" }, "2026-05")).toBe(false);
  });
  it("pas facturé avant le début, après la fin, ni s'il est désactivé", () => {
    expect(isFlatFeeDue({ ...base, frequency: "monthly", start_date: "2026-06-10" }, "2026-05")).toBe(false);
    expect(isFlatFeeDue({ ...base, frequency: "monthly", end_date: "2026-04-30" }, "2026-05")).toBe(false);
    expect(isFlatFeeDue({ ...base, frequency: "monthly", active: false }, "2026-05")).toBe(false);
  });
});
