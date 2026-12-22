import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { functionErrorMessage } from "@/lib/functionError";
import { fetchAll } from "../../supabase/functions/_shared/fetchAll";
import type { ActionReply, RequestAction } from "../../supabase/functions/_shared/requestActions";

const COLUMNS = `id, client_id, created_by, deadline_id, due_date, language, reminders, status, sent_at, mails_sent, last_contact_on, reminder_error, created_at,
  clients(id, company_name, email, status), document_request_items(id, position, label, status, note, client_note, documents(id, file_name, file_path)), client_correspondence(id, status, created_by)` as const;

/** Requests of one client or one deadline, the newest first. Without a filter: every open request the user handles. */
export function useDocumentRequests(filter: { clientId?: string; deadlineId?: string } = {}) {
  const { user } = useAuth();
  return useQuery({
    queryKey: ["document_requests", filter.clientId ?? null, filter.deadlineId ?? null],
    queryFn: async () => {
      const rows = await fetchAll((from, to) => {
        let q = supabase.from("document_requests").select(COLUMNS);
        q = filter.deadlineId ? q.eq("deadline_id", filter.deadlineId) : filter.clientId ? q.eq("client_id", filter.clientId) : q.eq("status", "open");
        return q.order("created_at", { ascending: false }).order("id").range(from, to);
      });
      return rows.map((r) => ({ ...r, document_request_items: [...r.document_request_items].sort((a, b) => a.position - b.position) }));
    },
    enabled: !!user,
  });
}
export type DocumentRequest = NonNullable<ReturnType<typeof useDocumentRequests>["data"]>[number];

export function useDocumentRequestAction() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: RequestAction): Promise<Omit<ActionReply, "code">> => {
      const { data, error } = await supabase.functions.invoke("document-requests", { body });
      if (error) throw new Error(await functionErrorMessage(error));
      return data;
    },
    // Accepting the last document also moves the deadline.
    onSettled: (_, __, { action }) => {
      if (action === "link" || action === "firm") return; // Only reads.
      ["document_requests", ...(action === "review" ? ["deadlines"] : [])].forEach((key) => qc.invalidateQueries({ queryKey: [key] }));
    },
  });
}
