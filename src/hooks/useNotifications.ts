import { useMemo, useState, useCallback } from "react";
import { useDeadlines } from "./useDeadlines";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { isAfter, isBefore, addDays, parseISO, startOfDay } from "date-fns";

export type NotificationType = "overdue" | "upcoming" | "compliance" | "ago";

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  description: string;
  clientName?: string;
  clientId?: string;
  dueDate?: string;
}

const DISMISSED_KEY = "nexusflow_dismissed_notifications";

function getDismissed(): string[] {
  try {
    return JSON.parse(localStorage.getItem(DISMISSED_KEY) || "[]");
  } catch {
    return [];
  }
}

function setDismissed(ids: string[]) {
  localStorage.setItem(DISMISSED_KEY, JSON.stringify(ids));
}

export function useNotifications() {
  const { user } = useAuth();
  const { data: deadlines } = useDeadlines();
  const [dismissed, setDismissedState] = useState<string[]>(getDismissed);

  const { data: complianceData } = useQuery({
    queryKey: ["compliance_notifications"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_compliance")
        .select("*, clients(company_name)")
        .in("kyc_status", ["expired", "not_started"]);
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const { data: gdprData } = useQuery({
    queryKey: ["gdpr_notifications"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("client_compliance")
        .select("*, clients(company_name)")
        .eq("gdpr_consent", false);
      if (error) throw error;
      return data;
    },
    enabled: !!user,
  });

  const notifications = useMemo<Notification[]>(() => {
    const items: Notification[] = [];
    const today = startOfDay(new Date());
    const weekFromNow = addDays(today, 7);

    // Deadline notifications
    if (deadlines) {
      for (const d of deadlines) {
        if (d.status === "completed") continue;
        // Skip AGO deadlines — handled separately with 30-day window
        if (d.title?.toLowerCase().includes("assemblée générale")) continue;
        const due = parseISO(d.due_date);
        const clientName = (d as any).clients?.company_name;

        if (isBefore(due, today)) {
          items.push({
            id: `deadline-overdue-${d.id}`,
            type: "overdue",
            title: d.title,
            description: `Overdue since ${d.due_date}`,
            clientName,
            clientId: d.client_id ?? undefined,
            dueDate: d.due_date,
          });
        } else if (isBefore(due, weekFromNow) || due.getTime() === weekFromNow.getTime()) {
          items.push({
            id: `deadline-upcoming-${d.id}`,
            type: "upcoming",
            title: d.title,
            description: `Due ${d.due_date}`,
            clientName,
            clientId: d.client_id ?? undefined,
            dueDate: d.due_date,
          });
        }
      }
    }

    // AGO-specific notifications (30-day window)
    if (deadlines) {
      for (const d of deadlines) {
        if (d.status === "completed" || d.status === "filed") continue;
        if (!d.title?.toLowerCase().includes("assemblée générale")) continue;
        const due = parseISO(d.due_date);
        const clientName = (d as any).clients?.company_name;
        const diffDays = Math.ceil((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

        if (diffDays < 0) {
          items.push({
            id: `ago-overdue-${d.id}`,
            type: "overdue",
            title: `AGO en retard — ${clientName ?? "Client"}`,
            description: `L'assemblée générale devait se tenir avant le ${d.due_date}`,
            clientName,
            clientId: d.client_id ?? undefined,
            dueDate: d.due_date,
          });
        } else if (diffDays <= 30) {
          items.push({
            id: `ago-upcoming-${d.id}`,
            type: "ago",
            title: `AGO dans ${diffDays} jour${diffDays > 1 ? "s" : ""}`,
            description: `${clientName ?? "Client"} — échéance le ${d.due_date}`,
            clientName,
            clientId: d.client_id ?? undefined,
            dueDate: d.due_date,
          });
        }
      }
    }

    // KYC compliance notifications
    if (complianceData) {
      for (const c of complianceData) {
        const clientName = (c as any).clients?.company_name;
        items.push({
          id: `compliance-kyc-${c.id}`,
          type: "compliance",
          title: `KYC ${c.kyc_status === "expired" ? "expired" : "not started"}`,
          description: `${clientName ?? "Client"} — KYC review needed`,
          clientName,
          clientId: c.client_id,
        });
      }
    }

    // GDPR consent missing
    if (gdprData) {
      for (const c of gdprData) {
        const clientName = (c as any).clients?.company_name;
        items.push({
          id: `compliance-gdpr-${c.id}`,
          type: "compliance",
          title: "GDPR consent missing",
          description: `${clientName ?? "Client"} — no GDPR consent recorded`,
          clientName,
          clientId: c.client_id,
        });
      }
    }

    // Sort: overdue first, then ago, then upcoming, then compliance
    const order: Record<NotificationType, number> = { overdue: 0, ago: 1, upcoming: 2, compliance: 3 };
    items.sort((a, b) => order[a.type] - order[b.type]);

    return items.filter((n) => !dismissed.includes(n.id));
  }, [deadlines, complianceData, gdprData, dismissed]);

  const dismiss = useCallback((id: string) => {
    setDismissedState((prev) => {
      const next = [...prev, id];
      setDismissed(next);
      return next;
    });
  }, []);

  const dismissAll = useCallback(() => {
    setDismissedState((prev) => {
      const next = [...prev, ...notifications.map((n) => n.id)];
      setDismissed(next);
      return next;
    });
  }, [notifications]);

  return { notifications, dismiss, dismissAll, count: notifications.length };
}
