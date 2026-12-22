import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { functionErrorMessage } from "@/lib/functionError";
import type { Json } from "@/integrations/supabase/types";
import type { MailStatus } from "@/lib/correspondence";

export interface ClientMail {
  /** One per e-mail: asking again with the same id never sends it twice. */
  requestId: string; clientId: string; subject: string; body: string;
  templateId?: string | null; deadlineId?: string | null; documentId?: string | null; vatSubmissionId?: string | null;
  documentRequestId?: string | null; statusMonth?: string | null;
}
export interface SentMail { id: string; status: MailStatus; error: string | null }

/** True once the firm's domain is verified, so the app itself can send. */
export function useCanSendEmail(): boolean {
  const { user } = useAuth();
  const { data } = useQuery({
    queryKey: ["email_senders", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("email_senders").select("status").eq("status", "verified").limit(1);
      if (error) throw error;
      return data.length > 0;
    },
    enabled: !!user,
    staleTime: 60_000,
  });
  return data ?? false;
}

function useMailRefresh() {
  const qc = useQueryClient();
  // An e-mail can also complete a VAT return, start a document request or finish a monthly update.
  return () => ["client_correspondence", "vat_submissions", "deadlines", "document_requests", "client_updates"].forEach((key) => qc.invalidateQueries({ queryKey: [key] }));
}

export function useSendClientEmail() {
  const refresh = useMailRefresh();
  return useMutation({
    mutationFn: async (body: ClientMail | { retryId: string }): Promise<SentMail> => {
      const { data, error } = await supabase.functions.invoke("send-client-email", { body });
      if (error) throw new Error(await functionErrorMessage(error));
      return data;
    },
    onSettled: refresh,
  });
}

export function useConfirmEmail() {
  const refresh = useMailRefresh();
  return useMutation({
    mutationFn: async (id: string) => {
      const { data, error } = await supabase.from("client_correspondence").update({ status: "confirmed" }).eq("id", id).eq("status", "opened").select("id");
      if (error) throw error;
      if (!data.length) throw new Error("Seul l'auteur peut confirmer cet e-mail");
    },
    onSuccess: refresh,
  });
}

export interface EmailDomain {
  canManage: boolean; configured?: boolean; sentTo?: string;
  sender?: { domain: string; from_email: string; status: "pending" | "verified" | "failed"; records: Json; checked_at: string | null } | null;
}
export type EmailDomainAction = { action: "status" | "check" | "remove" | "test" } | { action: "add"; domain: string; from: string } | { action: "from"; from: string };

async function emailDomain(body: EmailDomainAction): Promise<EmailDomain> {
  const { data, error } = await supabase.functions.invoke("email-domain", { body });
  if (error) throw new Error(await functionErrorMessage(error));
  return data;
}

export function useEmailDomain() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const key = ["email_domain", user?.id];
  const query = useQuery({ queryKey: key, queryFn: () => emailDomain({ action: "status" }), enabled: !!user, retry: 1 });
  const change = useMutation({
    mutationFn: emailDomain,
    onSuccess: (data) => {
      if (!data.sentTo) qc.setQueryData(key, data);
      qc.invalidateQueries({ queryKey: ["email_senders"] });
    },
  });
  return { query, change };
}
