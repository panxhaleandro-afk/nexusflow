import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import type { Database } from "@/integrations/supabase/types";

type DeadlineCategory = Database["public"]["Enums"]["deadline_category"];
type DeadlinePriority = Database["public"]["Enums"]["deadline_priority"];

interface GenerateDeadlinesParams {
  clientId: string;
  clientType: "business" | "physical_person";
  vatFrequency: "monthly" | "quarterly" | "none";
  year: number;
}

interface DeadlineToCreate {
  title: string;
  due_date: string;
  category: DeadlineCategory;
  client_id: string;
  created_by: string;
  recurring: boolean;
  recurrence_interval: string | null;
  priority: DeadlinePriority;
  description: string;
}

function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function nextBusinessDay(d: Date): Date {
  const day = d.getDay();
  if (day === 6) return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 2);
  if (day === 0) return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  return d;
}

function generateVatDeadlines(
  clientId: string,
  createdBy: string,
  frequency: "monthly" | "quarterly",
  year: number
): DeadlineToCreate[] {
  const deadlines: DeadlineToCreate[] = [];

  if (frequency === "monthly") {
    // Monthly VAT: due by the 20th of the following month
    for (let month = 0; month < 12; month++) {
      const periodMonth = month; // Jan=0 … Dec=11
      const dueMonth = (periodMonth + 1) % 12;
      const dueYear = periodMonth === 11 ? year + 1 : year;
      const dueDate = nextBusinessDay(new Date(dueYear, dueMonth, 20));
      const periodName = new Date(year, periodMonth, 1).toLocaleString("en", { month: "long" });

      deadlines.push({
        title: `VAT Return – ${periodName} ${year}`,
        due_date: formatDate(dueDate),
        category: "vat_return",
        client_id: clientId,
        created_by: createdBy,
        recurring: true,
        recurrence_interval: "monthly",
        priority: "high",
        description: `Monthly Belgian VAT declaration for ${periodName} ${year}. Due by the 20th of the following month.`,
      });
    }
  } else {
    // Quarterly VAT: due by the 20th of the month following quarter end
    const quarters = [
      { label: "Q1", periodMonths: "Jan–Mar", dueMonth: 3 },
      { label: "Q2", periodMonths: "Apr–Jun", dueMonth: 6 },
      { label: "Q3", periodMonths: "Jul–Sep", dueMonth: 9 },
      { label: "Q4", periodMonths: "Oct–Dec", dueMonth: 0 },
    ];

    for (const q of quarters) {
      const dueYear = q.label === "Q4" ? year + 1 : year;
      const dueDate = nextBusinessDay(new Date(dueYear, q.label === "Q4" ? 0 : q.dueMonth, 25));

      deadlines.push({
        title: `VAT Return – ${q.label} ${year} (${q.periodMonths})`,
        due_date: formatDate(dueDate),
        category: "vat_return",
        client_id: clientId,
        created_by: createdBy,
        recurring: true,
        recurrence_interval: "quarterly",
        priority: "high",
        description: `Quarterly Belgian VAT declaration for ${q.label} ${year} (${q.periodMonths}). Due by the 25th of the month following the quarter.`,
      });
    }
  }

  return deadlines;
}

function generateTaxFilingDeadlines(
  clientId: string,
  createdBy: string,
  clientType: "business" | "physical_person",
  year: number
): DeadlineToCreate[] {
  const deadlines: DeadlineToCreate[] = [];

  if (clientType === "physical_person") {
    // Personal income tax (IPP) – Tax-on-Web deadline typically June 30
    deadlines.push({
      title: `Personal Income Tax (IPP) – Tax year ${year - 1}`,
      due_date: formatDate(nextBusinessDay(new Date(year, 5, 30))), // June 30
      category: "income_tax",
      client_id: clientId,
      created_by: createdBy,
      recurring: true,
      recurrence_interval: "yearly",
      priority: "high",
      description: `Belgian personal income tax filing (IPP/PB) for tax year ${year - 1}, income year ${year - 1}. Tax-on-Web deadline: June 30, ${year}.`,
    });

    // Via accountant – extended deadline typically October 15
    deadlines.push({
      title: `IPP via Accountant – Tax year ${year - 1}`,
      due_date: formatDate(nextBusinessDay(new Date(year, 9, 15))), // October 15
      category: "income_tax",
      client_id: clientId,
      created_by: createdBy,
      recurring: true,
      recurrence_interval: "yearly",
      priority: "medium",
      description: `Extended deadline for personal income tax filing via accountant/mandatary for tax year ${year - 1}. Typically October 15, ${year}.`,
    });
  } else {
    // Corporate tax (ISOC) – 7 months after fiscal year-end (assuming Dec 31)
    // Filing deadline: typically September 30
    deadlines.push({
      title: `Corporate Tax (ISOC) – FY ${year - 1}`,
      due_date: formatDate(nextBusinessDay(new Date(year, 8, 30))), // September 30
      category: "corporate_tax",
      client_id: clientId,
      created_by: createdBy,
      recurring: true,
      recurrence_interval: "yearly",
      priority: "high",
      description: `Belgian corporate tax filing (ISOC/VenB) for fiscal year ending December 31, ${year - 1}. Due within 7 months after fiscal year-end.`,
    });

    // Advance corporate tax payments (précomptes / voorafbetalingen)
    const advancePayments = [
      { label: "VA1", dueMonth: 3, dueDay: 10 },  // April 10
      { label: "VA2", dueMonth: 6, dueDay: 10 },  // July 10
      { label: "VA3", dueMonth: 9, dueDay: 10 },  // October 10
      { label: "VA4", dueMonth: 11, dueDay: 20 }, // December 20
    ];

    for (const va of advancePayments) {
      deadlines.push({
        title: `Advance Payment ${va.label} – ${year}`,
        due_date: formatDate(nextBusinessDay(new Date(year, va.dueMonth, va.dueDay))),
        category: "advance_payment",
        client_id: clientId,
        created_by: createdBy,
        recurring: true,
        recurrence_interval: "quarterly",
        priority: "medium",
        description: `Belgian advance corporate tax payment (voorafbetaling) ${va.label} for tax year ${year}.`,
      });
    }
  }

  return deadlines;
}

export function useGenerateBelgianDeadlines() {
  const queryClient = useQueryClient();
  const { user } = useAuth();

  return useMutation({
    mutationFn: async ({ clientId, clientType, vatFrequency, year }: GenerateDeadlinesParams) => {
      if (!user) throw new Error("Not authenticated");

      // Get existing deadlines for this client to avoid duplicates
      const { data: existing, error: fetchErr } = await supabase
        .from("deadlines")
        .select("title, due_date")
        .eq("client_id", clientId);
      if (fetchErr) throw fetchErr;

      const existingSet = new Set(
        (existing || []).map((d) => `${d.title}||${d.due_date}`)
      );

      const allDeadlines: DeadlineToCreate[] = [];

      // VAT deadlines
      if (vatFrequency !== "none") {
        allDeadlines.push(
          ...generateVatDeadlines(clientId, user.id, vatFrequency, year)
        );
      }

      // Tax filing deadlines
      allDeadlines.push(
        ...generateTaxFilingDeadlines(clientId, user.id, clientType, year)
      );

      // Filter out duplicates
      const toInsert = allDeadlines.filter(
        (d) => !existingSet.has(`${d.title}||${d.due_date}`)
      );

      if (toInsert.length === 0) {
        return { inserted: 0, skipped: allDeadlines.length };
      }

      const { error } = await supabase.from("deadlines").insert(toInsert);
      if (error) throw error;

      return { inserted: toInsert.length, skipped: allDeadlines.length - toInsert.length };
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["deadlines"] });
    },
  });
}
