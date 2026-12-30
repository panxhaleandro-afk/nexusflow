import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import SavedDateInput from "@/components/SavedDateInput";

const toast = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));

const onSave = vi.fn();
const show = (value: string | null = "2026-05-01") => render(<SavedDateInput aria-label="Révision" value={value} onSave={onSave} />);
const field = () => screen.getByLabelText<HTMLInputElement>("Révision");
const type = (value: string) => fireEvent.change(field(), { target: { value } });

beforeEach(() => { onSave.mockReset().mockResolvedValue(true); toast.mockReset(); });
afterEach(cleanup);

it("saves nothing while the year is being typed, then the full date once", () => {
  show();
  for (const year of ["0002", "0020", "0202", "2027"]) type(`${year}-11-25`);
  expect(onSave).not.toHaveBeenCalled();
  fireEvent.blur(field());
  fireEvent.blur(field());
  expect(onSave.mock.calls).toEqual([["2027-11-25"]]);
});

it("saves with Enter", () => {
  show();
  type("2027-11-25");
  fireEvent.keyDown(field(), { key: "Enter" });
  fireEvent.blur(field());
  expect(onSave.mock.calls).toEqual([["2027-11-25"]]);
});

it("saves nothing when the date did not change", () => {
  show();
  fireEvent.blur(field());
  type("2027-11-25");
  type("2026-05-01");
  fireEvent.blur(field());
  expect(onSave).not.toHaveBeenCalled();
});

it.each(["0002-11-25", "1899-12-31", "2101-01-01"])("refuses %s and puts the saved date back", (value) => {
  show();
  type(value);
  fireEvent.blur(field());
  expect(onSave).not.toHaveBeenCalled();
  expect(field().value).toBe("2026-05-01");
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Date non enregistrée" }));
});

it("does not erase the saved date when the typed one is incomplete", () => {
  show();
  type("");
  Object.defineProperty(field(), "validity", { value: { badInput: true } });
  fireEvent.blur(field());
  expect(onSave).not.toHaveBeenCalled();
  expect(field().value).toBe("2026-05-01");
  expect(toast).toHaveBeenCalledTimes(1);
});

it("can be emptied on purpose", () => {
  show();
  type("");
  fireEvent.blur(field());
  expect(onSave.mock.calls).toEqual([[null]]);
});

it("saves the chosen date when the tab is closed before the field is left", () => {
  const { unmount } = show();
  type("2027-11-25");
  unmount();
  expect(onSave.mock.calls).toEqual([["2027-11-25"]]);
});

it("never saves a half-typed year when the tab is closed", () => {
  const { unmount } = show();
  type("0002-11-25");
  unmount();
  expect(onSave).not.toHaveBeenCalled();
});

it("shows the saved date again when saving fails", async () => {
  onSave.mockResolvedValue(false);
  show();
  type("2027-11-25");
  fireEvent.blur(field());
  await waitFor(() => expect(field().value).toBe("2026-05-01"));
});
