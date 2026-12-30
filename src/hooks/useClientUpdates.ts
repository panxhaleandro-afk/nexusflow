import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { format, startOfMonth, subMonths } from "date-fns";
import { useState } from "react";
import type { PreparedMail } from "@/components/EmailComposer";
import { useAuth } from "@/contexts/AuthContext";
import { useDocumentRequestAction, type DocumentRequest } from "@/hooks/useDocumentRequests";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { clientUpdate, updateMail, type ClientUpdate, type UpdateDeadline } from "@/lib/clientUpdate";
import { asLang } from "../../supabase/functions/_shared/documentRequests";
import { fetchAll } from "../../supabase/functions/_shared/fetchAll";

const iso = (d: Date) => format(d, "yyyy-MM-dd");
export const updateMonth = () => format(new Date(), "yyyy-MM");
export type UpdateClient = { id: string; company_name: string; email: string | null; preferred_language: string | null; created_by: string };

/** Requests the client knows about and still has to answer. */
const waiting = (requests: DocumentRequest[], clientId: string) => requests.filter((r) => r.client_id === clientId && r.status === "open" && r.sent_at && r.document_request_items.some((i) => i.status === "missing"));

/** The monthly list reports last month only, so nothing is told twice; an update in between runs until today. */
export function updateFor(client: UpdateClient, deadlines: UpdateDeadline[], requests: DocumentRequest[], monthly: boolean): ClientUpdate {
  const now = new Date(), thisMonth = startOfMonth(now), today = iso(now);
  const missing = waiting(requests, client.id).flatMap((r) => r.document_request_items.filter((i) => i.status === "missing").map((i) => i.label));
  return clientUpdate(deadlines, [...new Set(missing)], asLang(client.preferred_language), { doneFrom: iso(subMonths(thisMonth, 1)), doneTo: monthly ? iso(new Date(thisMonth.getTime() - 1)) : today, today });
}

export function useClientUpdateState(month: string) {
  const { user } = useAuth();
  const qc = useQueryClient();
  const state = useQuery({
    queryKey: ["client_updates", month],
    queryFn: async () => {
      const [rows, opened] = await Promise.all([
        fetchAll((from, to) => supabase.from("client_updates").select("client_id, state").eq("month", month).order("client_id").range(from, to)),
        fetchAll((from, to) => supabase.from("client_correspondence").select("id, client_id").eq("status_month", month).eq("status", "opened").eq("created_by", user!.id).order("id").range(from, to)),
      ]);
      return { handled: new Map(rows.map((r) => [r.client_id, r.state])), opened: new Map(opened.map((m) => [m.client_id, m.id])) };
    },
    enabled: !!user,
  });
  const skip = useMutation({
    mutationFn: async ({ clientId, undo }: { clientId: string; undo?: boolean }) => {
      const { error } = undo
        ? await supabase.from("client_updates").delete().eq("client_id", clientId).eq("month", month)
        // A colleague may have been faster: then there is nothing left to skip.
        : await supabase.from("client_updates").upsert({ client_id: clientId, month, state: "skipped", created_by: user!.id }, { onConflict: "client_id,month", ignoreDuplicates: true });
      if (error) throw error;
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ["client_updates"] }),
  });
  return { state, skip };
}

/** Writes the draft the moment it is opened, so it is never out of date. */
export function useUpdateDraft() {
  const action = useDocumentRequestAction();
  const { toast } = useToast();
  const [draft, setDraft] = useState<{ client: UpdateClient; mail: PreparedMail } | null>(null);
  const prepare = async (client: UpdateClient, update: ClientUpdate, requests: DocumentRequest[]) => {
    try {
      const answers = await Promise.allSettled(waiting(requests, client.id).map((r) => action.mutateAsync({ action: "link", id: r.id })));
      const links = answers.flatMap((a) => a.status === "fulfilled" && a.value.url ? [a.value.url] : []);
      const { firm = "" } = await action.mutateAsync({ action: "firm", clientId: client.id });
      const lang = asLang(client.preferred_language);
      setDraft({ client, mail: { ...updateMail(update, { lang, firm, links }), statusMonth: updateMonth(), notice: update.late.length ? `En retard, non mentionné dans l'e-mail : ${update.late.join(", ")}.` : undefined } });
    } catch (e) {
      toast({ title: "E-mail non préparé", description: (e as Error).message, variant: "destructive" });
    }
  };
  return { draft, prepare, preparing: action.isPending, close: () => setDraft(null) };
}
