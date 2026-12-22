import { describe, expect, it } from "vitest";
import { canRetry, dnsRecords, MAIL_STATUS } from "@/lib/correspondence";
import { reminderMailId } from "../../supabase/functions/_shared/reminders";

describe("e-mail history", () => {
  it("never calls an opened or old e-mail sent", () => {
    expect(MAIL_STATUS.opened.label).toBe("Ouvert dans la messagerie");
    expect(MAIL_STATUS.recorded.label).toBe("Enregistré");
  });
  it("repeats only failed or unanswered e-mails of the server", () => {
    expect(canRetry({ status: "failed", request_id: "r" })).toBe(true);
    expect(canRetry({ status: "sending", request_id: "r" })).toBe(true);
    expect(canRetry({ status: "sent", request_id: "r" })).toBe(false);
    expect(canRetry({ status: "opened", request_id: null })).toBe(false);
  });
  it("reads DNS records and ignores anything else", () => {
    expect(dnsRecords([{ type: "TXT", name: "a", value: "b" }, null, { type: "MX" }])).toEqual([{ type: "TXT", name: "a", value: "b" }]);
    expect(dnsRecords(null)).toEqual([]);
  });
});

describe("reminder id", () => {
  it("is the same for the same reminder and differs per type", async () => {
    const id = "11111111-1111-4111-8111-111111111111";
    const first = await reminderMailId(id, "due_date");
    expect(first).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-8[0-9a-f]{3}-8[0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(await reminderMailId(id, "due_date")).toBe(first);
    expect(await reminderMailId(id, "7_days_overdue")).not.toBe(first);
  });
});
