// @vitest-environment node
import { describe, expect, it } from "vitest";
import { requestTodo, type RequestState } from "@/lib/requestState";

const r = (over: Partial<RequestState> = {}, ...items: string[]): RequestState => ({ status: "open", reminders: true, sent_at: "2027-01-02T09:00:00Z", due_date: "2027-01-15", last_contact_on: "2027-01-02", mails_sent: 1, reminder_error: null, document_request_items: (items.length ? items : ["missing"]).map((status) => ({ status })), ...over });
describe("what the user has to do for a request", () => {
  it.each<[string, RequestState, string, boolean, string | null]>([
    ["nothing before the first reminder", r(), "2027-01-05", true, null], ["nothing when the app sends the reminder", r(), "2027-01-12", true, null],
    ["the reminder, without a sending domain", r(), "2027-01-12", false, "remind"], ["the reminder, after a failed attempt", r({ reminder_error: "x" }), "2027-01-12", true, "remind"],
    ["a call after four reminders", r({ mails_sent: 5, last_contact_on: "2027-01-29" }), "2027-02-05", true, "call"], ["check what came in, even before more is missing", r({}, "missing", "received"), "2027-01-12", false, "check"],
    ["check a document the client does not have", r({}, "accepted", "not_available"), "2027-01-05", true, "check"], ["send it first", r({ sent_at: null, mails_sent: 0, last_contact_on: null }), "2027-01-20", true, "send"],
    ["nothing once cancelled", r({ status: "cancelled" }, "received"), "2027-01-12", false, null],
  ])("%s", (_, request, today, byApp, todo) => expect(requestTodo(request, today, byApp)).toBe(todo));
});
