import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import TaskList from "@/components/TaskList";

const { update, toast } = vi.hoisted(() => ({ update: vi.fn(), toast: vi.fn() }));
const task = { id: "t1", title: "Préparer", status: "todo", due_date: "2026-05-01", created_by: "me", assigned_to: null, client_id: null };
const mutation = (mutateAsync = vi.fn()) => ({ mutateAsync, isPending: false });
vi.mock("@/hooks/useTasks", () => ({
  useTasks: () => ({ data: [task], isLoading: false, error: null }),
  useCreateTask: () => mutation(), useDeleteTask: () => mutation(), useUpdateTask: () => mutation(update),
}));
vi.mock("@/hooks/useFirm", () => ({ useFirmScope: () => ({ manages: () => false }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/components/AssigneeSelect", () => ({ default: () => null }));
vi.mock("@/components/TaskDocumentsPopover", () => ({ default: () => null }));
vi.mock("@/components/TimerControls", () => ({ TimerButton: () => null }));

const field = () => screen.getByLabelText<HTMLInputElement>("Date : Préparer");
const type = (value: string) => fireEvent.change(field(), { target: { value } });

beforeEach(() => {
  update.mockReset().mockResolvedValue({}); toast.mockReset();
  render(<TaskList deadlineId="d1" assignee="me" />);
});
afterEach(cleanup);

it("keeps the task date when the typed one is incomplete", () => {
  type("");
  Object.defineProperty(field(), "validity", { value: { badInput: true } });
  fireEvent.blur(field());
  expect(update).not.toHaveBeenCalled();
  expect(field().value).toBe("2026-05-01");
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Date non enregistrée" }));
});

it("refuses an impossible year", () => {
  type("0002-05-01");
  fireEvent.blur(field());
  expect(update).not.toHaveBeenCalled();
  expect(field().value).toBe("2026-05-01");
});

it("saves a complete date once", () => {
  type("2027-02-03");
  expect(update).not.toHaveBeenCalled();
  fireEvent.blur(field());
  fireEvent.blur(field());
  expect(update.mock.calls).toEqual([[{ id: "t1", due_date: "2027-02-03" }]]);
});

it("can still be emptied on purpose", () => {
  type("");
  fireEvent.blur(field());
  expect(update.mock.calls).toEqual([[{ id: "t1", due_date: null }]]);
});

it("shows the saved date again when saving fails", async () => {
  update.mockRejectedValue(new Error("coupure"));
  type("2027-02-03");
  fireEvent.blur(field());
  await waitFor(() => expect(field().value).toBe("2026-05-01"));
  expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Modification impossible" }));
});
