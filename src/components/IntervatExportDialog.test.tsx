import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import IntervatExportDialog from "./IntervatExportDialog";
import { vatPeriodFromDeadline } from "@/lib/intervat/period";

const m = vi.hoisted(() => ({ download: vi.fn(), toast: vi.fn() }));
vi.mock("@/lib/intervat/vatReturnXml", () => ({ downloadVatReturnFile: m.download }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: m.toast }) }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("period of a VAT deadline", () => {
  it.each([
    ["VAT Return – January 2026", "2026-02-20", "monthly", 2026, 1],
    ["VAT Return – December 2026", "2027-01-20", "monthly", 2026, 12],
    ["VAT Return – Q4 2026 (Oct–Dec)", "2027-01-25", "quarterly", 2026, 4],
    ["TVA M03 2026", "2026-04-20", "monthly", 2026, 3],
    ["TVA Q1 2026", "2026-04-25", "quarterly", 2026, 1],
    ["Déclaration TVA février 2026", "2026-03-20", "monthly", 2026, 2],
    ["Déclaration TVA T3 2026", "2026-10-25", "quarterly", 2026, 3],
    ["Btw-aangifte maart 2026", "2026-04-20", "monthly", 2026, 3],
    ["Q3 VAT Return", "2026-10-25", "quarterly", 2026, 3],
    ["Q4 VAT Return", "2027-01-25", "quarterly", 2026, 4],
  ] as const)("%s", (title, due_date, frequency, year, periodNumber) => {
    expect(vatPeriodFromDeadline({ title, due_date })).toEqual({ frequency, year, periodNumber });
  });
  it.each(["Déclaration TVA", "TVA M13 2026", "TVA Q7 2026"])("does not guess for %s", (title) => {
    expect(vatPeriodFromDeadline({ title, due_date: "2026-04-20" })).toBeNull();
  });
});

const dialog = (id: string, title = "VAT Return – January 2026") =>
  <IntervatExportDialog open onOpenChange={() => {}} deadline={{ id, title, due_date: "2026-02-20" }} clientVatNumber="BE 0123.456.789" clientName={id} />;
const amounts = () => screen.getAllByPlaceholderText("0.00") as HTMLInputElement[];
const exportFile = () => fireEvent.click(screen.getByRole("button", { name: /Exporter/ }));

it("exports January as a month, for the client's VAT number", () => {
  render(dialog("a"));
  fireEvent.change(amounts()[0], { target: { value: "100" } });
  exportFile();
  expect(m.download).toHaveBeenCalledWith(expect.objectContaining({ declarantVatNumber: "0123456789", frequency: "monthly", period: "2026-01", periodNumber: 1, gridCases: [{ caseNumber: "00", amount: 100 }] }));
});
it("starts empty for the next client", () => {
  const { rerender } = render(dialog("a"));
  fireEvent.change(amounts()[0], { target: { value: "100" } });
  rerender(dialog("b"));
  expect(amounts()[0].value).toBe("");
});
it("asks for the period instead of exporting a guess", () => {
  render(dialog("a", "Déclaration TVA"));
  exportFile();
  expect(m.download).not.toHaveBeenCalled();
  expect(m.toast).toHaveBeenCalledWith(expect.objectContaining({ variant: "destructive" }));
});
