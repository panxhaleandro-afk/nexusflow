import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

export interface EmailTemplate {
  id: string;
  name: string;
  subject_template: string;
  body_template: string;
  category: string;
  language: string;
  is_system: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ClientCorrespondence {
  id: string;
  client_id: string;
  template_id: string | null;
  subject: string;
  body: string;
  recipient_email: string | null;
  sent_at: string;
  created_by: string;
  deadline_id: string | null;
  document_id: string | null;
  status: string;
  error: string | null;
  request_id: string | null;
  document_request_id: string | null;
  status_month: string | null;
}

export function useEmailTemplates(category?: string) {
  return useQuery({
    queryKey: ["email_templates", category],
    queryFn: async () => {
      let query = supabase
        .from("email_templates")
        .select("*")
        .order("category")
        .order("name");
      if (category) query = query.eq("category", category);
      const { data, error } = await query;
      if (error) throw error;
      return data as EmailTemplate[];
    },
  });
}

export function useCreateEmailTemplate() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (template: Omit<EmailTemplate, "id" | "created_by" | "created_at" | "updated_at" | "is_system">) => {
      const { data, error } = await supabase
        .from("email_templates")
        .insert({ ...template, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["email_templates"] }),
  });
}

export function useClientCorrespondence(clientId: string | undefined) {
  return useQuery({
    queryKey: ["client_correspondence", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_correspondence")
        .select("*")
        .eq("client_id", clientId!)
        .order("sent_at", { ascending: false });
      if (error) throw error;
      return data as ClientCorrespondence[];
    },
    enabled: !!clientId,
  });
}

/** Logs that an e-mail was handed to the user's own mail program. Only the server can log one as sent. */
export function useLogCorrespondence() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  return useMutation({
    mutationFn: async (entry: Pick<ClientCorrespondence, "client_id" | "template_id" | "subject" | "body" | "recipient_email" | "deadline_id"> & Partial<Pick<ClientCorrespondence, "document_request_id" | "status_month">>) => {
      const { data, error } = await supabase
        .from("client_correspondence")
        .insert({ ...entry, created_by: user!.id })
        .select()
        .single();
      if (error) throw error;
      return data;
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["client_correspondence", data.client_id] });
      if (data.document_request_id) queryClient.invalidateQueries({ queryKey: ["document_requests"] });
      if (data.status_month) queryClient.invalidateQueries({ queryKey: ["client_updates"] });
    },
  });
}

/** Replace {{variable}} placeholders with values from a context object */
export function renderTemplate(template: string, variables: Record<string, string>): string {
  let result = template;

  // Handle {{#if var}}...{{/if}} blocks
  result = result.replace(/\{\{#if (\w+)\}\}([\s\S]*?)\{\{\/if\}\}/g, (_, varName, content) => {
    return variables[varName] ? content : "";
  });

  // Replace {{variable}} placeholders
  result = result.replace(/\{\{(\w+)\}\}/g, (match, varName) => {
    return variables[varName] !== undefined ? variables[varName] : match;
  });

  // Clean up empty lines left by removed blocks
  result = result.replace(/\n{3,}/g, "\n\n");

  return result.trim();
}

/** Get available template variables for a given context */
export function getTemplateVariables(context: {
  client?: any;
  deadline?: any;
  profile?: any;
}): Record<string, string> {
  const vars: Record<string, string> = {};
  
  if (context.client) {
    vars.client_name = context.client.company_name || "";
    vars.contact_person = context.client.contact_person || context.client.company_name || "";
    vars.client_email = context.client.email || "";
    vars.vat_number = context.client.vat_number || "";
    vars.company_number = context.client.company_number || "";
  }

  if (context.deadline) {
    vars.deadline_title = context.deadline.title || "";
    vars.due_date = context.deadline.due_date
      ? new Date(context.deadline.due_date + "T00:00:00").toLocaleDateString("fr-BE")
      : "";
    vars.period = context.deadline.title || "";
    vars.filing_reference = context.deadline.filing_reference || "";
    vars.category = context.deadline.category || "";
  }

  if (context.profile) {
    vars.sender_name = context.profile.full_name || "";
  }

  // Defaults
  vars.missing_documents = "• [Document 1]\n• [Document 2]";
  vars.vat_balance = "";

  return vars;
}
