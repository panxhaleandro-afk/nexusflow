import { describe, it, expect } from "vitest";
import { normalizeStatus, nextStatus, prevStatus, canTransition, statusAfterDocument } from "./deadlineStatus";

describe("deadline workflow", () => {
  it("maps legacy statuses", () => {
    expect(normalizeStatus("overdue")).toBe("pending");
    expect(normalizeStatus("documents_requested")).toBe("in_progress");
    expect(normalizeStatus("prepared")).toBe("in_progress");
    expect(normalizeStatus("under_review")).toBe("in_progress");
    expect(normalizeStatus("filed")).toBe("filed");
  });
  it("steps forward and back", () => {
    expect(nextStatus("pending")).toBe("in_progress");
    expect(nextStatus("filed")).toBeNull();
    expect(prevStatus("pending")).toBeNull();
    expect(prevStatus("documents_received")).toBe("in_progress");
  });
  it("sent-to-client is locked, only unlock to done", () => {
    expect(canTransition("filed", "in_progress")).toBe(false);
    expect(canTransition("filed", "completed")).toBe(true);
    expect(canTransition("pending", "filed")).toBe(true);
  });
  it("document upload suggests docs received", () => {
    expect(statusAfterDocument("pending")).toBe("documents_received");
    expect(statusAfterDocument("completed")).toBeNull();
  });
});
