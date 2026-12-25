import { useState, useMemo, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { billingClientId, sourceDescription } from "../../supabase/functions/_shared/billingClient";
import { isInvoiceableTimeEntry } from "@/lib/timeApproval";
import { ADVANCE_USAGE_SELECT, advanceDeductions, advanceUsage, openAdvanceInvoices, type AdvanceUsageLine } from "@/lib/advances";
import { hasHourlyRate, roundCents, timeAmounts } from "@/lib/timeAmounts";
import { useQuery as useRQ } from "@tanstack/react-query";
import { useSubscription } from "@/hooks/useSubscription";
import { FeatureGate } from "@/components/FeatureGate";
import { ProBadge } from "@/components/ProBadge";
import { useInvoices, useCreateInvoice, useUpdateInvoice, useDeleteInvoice } from "@/hooks/useInvoices";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useTimeEntries } from "@/hooks/useTimeEntries";
import { useClients } from "@/hooks/useClients";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { format } from "date-fns";
import { Plus, Trash2, Receipt, Download, PenLine, FileCode, BarChart3, Eye, Lock, FileX, Bell, ClipboardList } from "lucide-react";
import { generateInvoicePdf } from "@/lib/generateInvoicePdf";
import { generateCreditNotePdf } from "@/lib/generateCreditNotePdf";
import { generatePurchaseOrderPdf } from "@/lib/generatePurchaseOrderPdf";
import { downloadUblXml } from "@/lib/einvoice/ubl21Xml";
import { PeppolSendButton } from "@/components/PeppolSendButton";
import { PeppolHistoryButton } from "@/components/PeppolHistoryButton";
import { ClientPaymentsSection } from "@/components/ClientPaymentsSection";
import { validateUblData } from "@/lib/einvoice/validateUbl";
import { invoiceToUbl } from "../../supabase/functions/_shared/ublInvoice";
import { ZeroVatReasonDialog } from "@/components/ZeroVatReason";
import ManualInvoiceDialog from "@/components/ManualInvoiceDialog";
import InvoicePreviewDialog from "@/components/InvoicePreviewDialog";
import BillingAnalytics from "@/components/BillingAnalytics";
import ExpensesTab from "@/components/ExpensesTab";
import CreditNoteDialog from "@/components/CreditNoteDialog";
import PurchaseOrderDialog from "@/components/PurchaseOrderDialog";
import InvoiceNumberEditDialog from "@/components/InvoiceNumberEditDialog";
import { useExpenses } from "@/hooks/useExpenses";
import { useCreditNotes } from "@/hooks/useCreditNotes";
import { usePurchaseOrders, useUpdatePurchaseOrder, useDeletePurchaseOrder } from "@/hooks/usePurchaseOrders";
import { useSuppliers } from "@/hooks/useSuppliers";
import { Wallet, Paperclip } from "lucide-react";
import QuickRebillableExpenseForm from "@/components/QuickRebillableExpenseForm";
import MonthlyBillingCalendar from "@/components/MonthlyBillingCalendar";
import { OdooInvoiceButton } from "@/components/OdooInvoiceButton";
import { pendingDraftInvoices } from "@/lib/draftInvoiceReminders";
import { useOdooDelegation } from "@/hooks/useOdooDelegation";
import { odooManagesInvoice, odooLocksInvoiceStatus } from "../../supabase/functions/_shared/odooHandoff";

const statusColors: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600 border-slate-200",
  sent: "bg-sky-50 text-sky-700 border-sky-200",
  paid: "bg-emerald-50 text-emerald-700 border-emerald-200",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200",
};

const statusDots: Record<string, string> = {
  draft: "bg-slate-400",
  sent: "bg-sky-500",
  paid: "bg-emerald-500",
  cancelled: "bg-rose-500",
};

const poStatusColors: Record<string, string> = {
  draft: "bg-slate-100 text-slate-600 border-slate-200",
  sent: "bg-sky-50 text-sky-700 border-sky-200",
  confirmed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  received: "bg-teal-50 text-teal-700 border-teal-200",
  cancelled: "bg-rose-50 text-rose-700 border-rose-200",
};

const poStatusDots: Record<string, string> = {
  draft: "bg-slate-400",
  sent: "bg-sky-500",
  confirmed: "bg-emerald-500",
  received: "bg-teal-500",
  cancelled: "bg-rose-500",
};

const poStatusLabels: Record<string, string> = {
  draft: "Brouillon",
  sent: "Envoyé",
  confirmed: "Confirmé",
  received: "Reçu",
  cancelled: "Annulé",
};

const einvoiceStatusColors: Record<string, string> = {
  not_sent: "bg-slate-100 text-slate-600 border-slate-200",
  queued: "bg-amber-50 text-amber-700 border-amber-200",
  sent: "bg-sky-50 text-sky-700 border-sky-200",
  delivered: "bg-emerald-50 text-emerald-700 border-emerald-200",
  rejected: "bg-rose-50 text-rose-700 border-rose-200",
};

const einvoiceDots: Record<string, string> = {
  not_sent: "bg-slate-400",
  queued: "bg-amber-500",
  sent: "bg-sky-500",
  delivered: "bg-emerald-500",
  rejected: "bg-rose-500",
};

const einvoiceStatusLabels: Record<string, string> = {
  not_sent: "Non envoyé",
  queued: "En file",
  sent: "Envoyé",
  delivered: "Délivré",
  rejected: "Rejeté",
};

function formatCurrency(amount: number) {
  return `€${amount.toFixed(2)}`;
}

export default function Invoices() {
  const { data: odooDelegated = false, isLoading: odooLoading, isError: odooError } = useOdooDelegation();
  const managedByOdoo = (invoice: { odoo_move_id?: number | null }) => odooLoading || odooError || odooManagesInvoice(odooDelegated, invoice);
  // While the setting is unknown, assume delegation so a draft is never issued locally by mistake.
  const odooAssumed = odooLoading || odooError || odooDelegated;
  const statusLockedByOdoo = (invoice: { odoo_move_id?: number | null; status?: string | null }) => odooLocksInvoiceStatus(odooAssumed, invoice);
  const { isFreemium } = useSubscription();
  const { data: invoices = [], isLoading } = useInvoices();
  const { data: entries = [] } = useTimeEntries();
  const { data: expenses = [] } = useExpenses();
  const { data: clients = [] } = useClients();
  const { data: companyProfile } = useCompanyProfile();
  const { data: suppliers = [] } = useSuppliers();
  const createInvoice = useCreateInvoice();
  const updateInvoice = useUpdateInvoice();
  const deleteInvoice = useDeleteInvoice();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [manualDialogOpen, setManualDialogOpen] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "invoices";
  const showDraftsOnly = searchParams.get("status") === "draft";
  const visibleInvoices = showDraftsOnly ? pendingDraftInvoices(invoices) : invoices;
  useEffect(() => {
    const prep = searchParams.get("prepare");
    if (!prep) return;
    if (!clients.length) return;
    setSelectedClientId(billingClientId(prep, clients));
    setDialogOpen(true);
    setSearchParams((prev) => { const n = new URLSearchParams(prev); n.delete("prepare"); return n; }, { replace: true });
  }, [searchParams, setSearchParams, clients]);
  const [groupByCategory, setGroupByCategory] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    return window.localStorage.getItem("invoice_group_by_category") === "1";
  });
  const [previewInvoiceId, setPreviewInvoiceId] = useState<string | null>(null);
  const [creditNoteInvoiceId, setCreditNoteInvoiceId] = useState<string | null>(null);
  const { data: creditNotes = [] } = useCreditNotes();
  const { data: purchaseOrders = [], isLoading: poLoading } = usePurchaseOrders();
  const updatePO = useUpdatePurchaseOrder();
  const deletePO = useDeletePurchaseOrder();
  const [poDialogOpen, setPoDialogOpen] = useState(false);
  const [editNumberInvoice, setEditNumberInvoice] = useState<{ id: string; current: string } | null>(null);
  const [editNumberValue, setEditNumberValue] = useState("");
  const [savingNumber, setSavingNumber] = useState(false);
  const [confirmCancelOpen, setConfirmCancelOpen] = useState(false);

  const openEditNumber = (inv: any) => {
    setEditNumberInvoice({ id: inv.id, current: inv.invoice_number });
    setEditNumberValue(inv.invoice_number);
  };

  const handleSaveInvoiceNumber = async (explicit?: string) => {
    if (!editNumberInvoice) return;
    const next = (explicit ?? editNumberValue).trim();
    if (!next) {
      toast({ title: "Numéro requis", variant: "destructive" });
      return;
    }
    if (!/^\d{4}-\d{3,}$/.test(next)) {
      toast({
        title: "Format invalide",
        description: "Le numéro doit suivre le format AAAA-NNN (ex. 2025-001).",
        variant: "destructive",
      });
      return;
    }
    if (next === editNumberInvoice.current) {
      setEditNumberInvoice(null);
      return;
    }
    const duplicate = (invoices as any[]).some(
      (i) => i.id !== editNumberInvoice.id && i.invoice_number?.toLowerCase() === next.toLowerCase()
    );
    if (duplicate) {
      toast({
        title: "Numéro déjà utilisé",
        description: `Le numéro ${next} est déjà attribué à une autre facture.`,
        variant: "destructive",
      });
      return;
    }
    setSavingNumber(true);
    try {
      await updateInvoice.mutateAsync({ id: editNumberInvoice.id, invoice_number: next });
      try {
        const { data: { user } } = await supabase.auth.getUser();
        if (user) {
          await supabase.from("audit_log").insert({
            user_id: user.id,
            action: "update_invoice_number",
            table_name: "invoices",
            record_id: editNumberInvoice.id,
            details: { from: editNumberInvoice.current, to: next },
          });
        }
      } catch { /* the number is saved; a failed audit entry must not block it */ }
      toast({ title: "Numéro de facture mis à jour" });
      setEditNumberInvoice(null);
    } catch (err: any) {
      const msg = err?.code === "23505" || /duplicate|unique/i.test(err?.message || "")
        ? "Ce numéro est déjà utilisé"
        : err?.message || "Erreur de mise à jour";
      toast({ title: "Erreur", description: msg, variant: "destructive" });
    } finally {
      setSavingNumber(false);
    }
  };

  const handleExportCreditNotePdf = async (cn: any) => {
    try {
      let logoBase64: string | null = null;
      if (companyProfile?.logo_url) {
        try {
          const resp = await fetch(companyProfile.logo_url);
          const blob = await resp.blob();
          logoBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
        } catch { /* skip */ }
      }

      await generateCreditNotePdf(
        {
          credit_note_number: cn.credit_note_number,
          issue_date: cn.issue_date,
          reason: cn.reason,
          subtotal: Number(cn.subtotal),
          vat_amount: Number(cn.vat_amount),
          total: Number(cn.total),
          original_invoice_number: cn.invoices?.invoice_number || "—",
          clients: cn.invoices?.clients || null,
          credit_note_lines: (cn.credit_note_lines || []).map((l: any) => ({
            description: l.description,
            quantity: Number(l.quantity),
            unit_price: Number(l.unit_price),
            vat_rate: Number(l.vat_rate),
            line_total: Number(l.line_total),
          })),
        },
        { ...companyProfile, logoBase64 }
      );
    } catch (err: any) {
      toast({ title: "Erreur export PDF", description: err.message, variant: "destructive" });
    }
  };
  const handleExportPdf = async (invoiceId: string) => {
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data, error } = await supabase
        .from("invoices")
        .select("*, clients(company_name, vat_number, address, postal_code, city), invoice_lines!invoice_lines_invoice_id_fkey(*)")
        .eq("id", invoiceId)
        .single();
      if (error) throw error;

      let logoBase64: string | null = null;
      if (companyProfile?.logo_url) {
        try {
          const resp = await fetch(companyProfile.logo_url);
          const blob = await resp.blob();
          logoBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
        } catch { /* skip logo if fetch fails */ }
      }

      await generateInvoicePdf(data as any, { ...companyProfile, logoBase64 });
    } catch (err: any) {
      toast({ title: "Erreur export PDF", description: err.message, variant: "destructive" });
    }
  };

  const [zeroVatInvoiceId, setZeroVatInvoiceId] = useState<string | null>(null);

  const handleExportUbl = async (invoiceId: string) => {
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data, error } = await supabase
        .from("invoices")
        .select("*, clients(company_name, company_number, vat_number, address, postal_code, city, country, peppol_participant_id, peppol_endpoint_id), invoice_lines!invoice_lines_invoice_id_fkey(*)")
        .eq("id", invoiceId)
        .single();
      if (error) throw error;

      if (!data.zero_vat_reason && data.invoice_lines.some((l) => Number(l.vat_rate) === 0)) {
        setZeroVatInvoiceId(invoiceId);
        return;
      }

      const ublData = invoiceToUbl(data, data.clients ?? {}, companyProfile ?? {});
      const validation = validateUblData(ublData);

      if (!validation.valid) {
        toast({
          title: "Validation EN 16931 échouée",
          description: validation.errors.join(" • "),
          variant: "destructive",
        });
        return;
      }

      if (validation.warnings.length > 0) {
        toast({
          title: "Avertissements Peppol",
          description: validation.warnings.slice(0, 3).join(" • "),
        });
      }

      downloadUblXml(ublData);

      // Update einvoice_status to queued
      await updateInvoice.mutateAsync({ id: invoiceId, einvoice_status: "queued" });
      toast({ title: "UBL XML téléchargé", description: "Statut e-facture mis à jour → En file" });
    } catch (err: any) {
      toast({ title: "Erreur export UBL", description: err.message, variant: "destructive" });
    }
  };

  // Uninvoiced services and rebillable expenses grouped by client
  const uninvoicedByClient = useMemo(() => {
    const uninvoiced = (entries as any[]).filter((e) => isInvoiceableTimeEntry(e));
    const grouped: Record<string, { name: string; entries: any[]; missingRates: number; expenseCount: number; total: number }> = {};
    for (const e of uninvoiced) {
      const cid = billingClientId(e.client_id, clients);
      if (!grouped[cid]) grouped[cid] = { name: clients.find((c) => c.id === cid)?.company_name || "Unknown", entries: [], missingRates: 0, expenseCount: 0, total: 0 };
      if (!hasHourlyRate(e)) { grouped[cid].missingRates += 1; continue; }
      grouped[cid].entries.push(e);
      grouped[cid].total += timeAmounts(e.duration_minutes, Number(e.hourly_rate)).line_total;
    }
    for (const expense of expenses) {
      if (!expense.client_id || !expense.rebillable || expense.invoiced) continue;
      const cid = billingClientId(expense.client_id, clients);
      if (!grouped[cid]) {
        grouped[cid] = { name: clients.find((c) => c.id === cid)?.company_name || "Client", entries: [], missingRates: 0, expenseCount: 0, total: 0 };
      }
      grouped[cid].expenseCount += 1;
      grouped[cid].total += Number(expense.amount) * (1 + Number(expense.markup_percent || 0) / 100);
    }
    return grouped;
  }, [entries, expenses, clients]);

  const selectedEntries = selectedClientId ? uninvoicedByClient[selectedClientId]?.entries || [] : [];
  const missingRates = uninvoicedByClient[selectedClientId]?.missingRates ?? 0;
  const rebillableExpenses = selectedClientId
    ? (expenses as any[]).filter((x) => x.client_id && billingClientId(x.client_id, clients) === selectedClientId && x.rebillable && !x.invoiced)
    : [];
  const [excludedExpenseIds, setExcludedExpenseIds] = useState<Set<string>>(new Set());
  const selectedExpenses = rebillableExpenses.filter((x) => !excludedExpenseIds.has(x.id));
  const hasSelectedItems = selectedEntries.length > 0 || selectedExpenses.length > 0;
  const expenseLine = (x: any) => {
    const base = Number(x.amount) * (1 + Number(x.markup_percent || 0) / 100);
    const rate = Number(x.amount) > 0 && x.vat_amount != null
      ? Math.round((Number(x.vat_amount) / Number(x.amount)) * 100)
      : 21;
    return {
      expense_id: x.id,
      description: sourceDescription(`Frais refacturés — ${x.description || x.category} (${format(new Date(x.expense_date), "dd/MM/yyyy")})`, x.client_id, selectedClientId, clients),
      quantity: 1,
      unit_price: parseFloat(base.toFixed(2)),
      vat_rate: rate,
      line_total: parseFloat(base.toFixed(2)),
    };
  };
  const expenseLines = selectedExpenses.map(expenseLine);

  const mandateLabels: Record<string, string> = {
    vat_returns: "TVA — Déclarations",
    income_tax: "IPP — Impôt des personnes physiques",
    corporate_tax: "ISOC — Impôt des sociétés",
    annual_accounts: "Comptes annuels",
    payroll: "Paie / Social",
    bookkeeping: "Comptabilité",
    advisory: "Conseil",
    other: "Autres prestations",
  };

  type MergedLine = { time_entry_id?: string; expense_id?: string; description: string; quantity: number; unit_price: number; vat_rate: number; line_total: number };

  const buildMergedLines = (entries: any[]): MergedLine[] => {
    // One line per file, mandate and rate: an average rate would not multiply back to the line total.
    const groups = new Map<string, any[]>();
    for (const e of entries) {
      const key = `${e.client_id}|${e.client_mandates?.mandate_type || "other"}|${Number(e.hourly_rate)}`;
      const group = groups.get(key) ?? [];
      group.push(e);
      groups.set(key, group);
    }
    return [...groups.values()].map((list) => {
      const key = list[0].client_mandates?.mandate_type || "other";
      const dates = list.map((e) => e.date).sort();
      const minD = dates[0];
      const maxD = dates[dates.length - 1];
      const range = minD === maxD
        ? format(new Date(minD), "dd/MM/yyyy")
        : `du ${format(new Date(minD), "dd/MM/yyyy")} au ${format(new Date(maxD), "dd/MM/yyyy")}`;
      return {
        description: sourceDescription(`${mandateLabels[key] || key} — prestations ${range}`, list[0].client_id, selectedClientId, clients),
        vat_rate: 21,
        ...timeAmounts(list.reduce((s, e) => s + (e.duration_minutes || 0), 0), Number(list[0].hourly_rate)),
      };
    });
  };
  const timeLines: MergedLine[] = groupByCategory
    ? buildMergedLines(selectedEntries)
    : selectedEntries.map((e: any) => ({
        time_entry_id: e.id,
        description: sourceDescription(`${e.description || "Time entry"} (${format(new Date(e.date), "dd/MM/yyyy")})`, e.client_id, selectedClientId, clients),
        vat_rate: 21,
        ...timeAmounts(e.duration_minutes, Number(e.hourly_rate)),
      }));
  // Issued advances of this client with something left to deduct.
  const { data: advanceLines = [] } = useRQ({
    queryKey: ["advance_deductions"],
    queryFn: async () => {
      const { data, error } = await supabase.from("invoice_lines").select(ADVANCE_USAGE_SELECT).eq("is_advance_deduction", true);
      if (error) throw error;
      return (data ?? []) as unknown as AdvanceUsageLine[];
    },
  });
  const openAdvances = openAdvanceInvoices((invoices as any[]).filter((i) => i.client_id === selectedClientId), advanceUsage(advanceLines));
  const [excludedAdvanceIds, setExcludedAdvanceIds] = useState<Set<string>>(new Set());
  const sourceLines = [...timeLines, ...expenseLines];
  const grossSubtotal = roundCents(sourceLines.reduce((s, l) => s + l.line_total, 0));
  const deduction = advanceDeductions(grossSubtotal, openAdvances.filter((a) => !excludedAdvanceIds.has(a.id)));
  const billedLines = [...sourceLines, ...deduction.lines];
  const subtotal = roundCents(billedLines.reduce((s, l) => s + l.line_total, 0));
  const vatAmount = roundCents(billedLines.reduce((s, l) => s + l.line_total * l.vat_rate / 100, 0));
  const total = roundCents(subtotal + vatAmount);

  const toggleGroupBy = (v: boolean) => {
    setGroupByCategory(v);
    if (typeof window !== "undefined") {
      window.localStorage.setItem("invoice_group_by_category", v ? "1" : "0");
    }
  };

  const handleCreateInvoice = async () => {
    if (!selectedClientId || !hasSelectedItems) return;
    try {
      const lines: MergedLine[] = [...timeLines];
      if (groupByCategory && expenseLines.length > 1) {
        const groups = new Map<string, { source: string; rate: number; amount: number }>();
        for (const expense of selectedExpenses) {
          const line = expenseLine(expense);
          const key = `${expense.client_id}|${line.vat_rate}`;
          const group = groups.get(key) ?? { source: expense.client_id, rate: line.vat_rate, amount: 0 };
          group.amount += line.line_total;
          groups.set(key, group);
        }
        for (const group of groups.values()) {
          const amount = Number(group.amount.toFixed(2));
          lines.push({ description: sourceDescription("Frais refacturés", group.source, selectedClientId, clients), quantity: 1, unit_price: amount, vat_rate: group.rate, line_total: amount });
        }
      } else {
        lines.push(...expenseLines);
      }
      lines.push(...(deduction.lines as any));

      // Calculate due_date from client's payment_delay_days
      const selectedClient = (clients as any[]).find((c: any) => c.id === selectedClientId);
      const delayDays = (selectedClient as any)?.payment_delay_days ?? 30;
      const issueDate = new Date();
      const dueDate = new Date(issueDate);
      dueDate.setDate(dueDate.getDate() + delayDays);

      await createInvoice.mutateAsync({
        client_id: selectedClientId,
        issue_date: format(issueDate, "yyyy-MM-dd"),
        due_date: format(dueDate, "yyyy-MM-dd"),
        subtotal,
        vat_amount: vatAmount,
        total,
        lines,
        time_entry_ids: selectedEntries.map((e: any) => e.id),
        expense_ids: selectedExpenses.map((x: any) => x.id),
      });
      toast({ title: "Facture créée" });
      setDialogOpen(false);
      setSelectedClientId("");
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  const handleStatusChange = async (id: string, status: string) => {
    try {
      await updateInvoice.mutateAsync({ id, status });
      toast({ title: `Facture marquée ${status}` });
    } catch (err: any) {
      toast({ title: "Erreur mise à jour", description: err.message, variant: "destructive" });
    }
  };

  const handleEinvoiceStatusChange = async (id: string, einvoice_status: string) => {
    try {
      await updateInvoice.mutateAsync({ id, einvoice_status });
      toast({ title: `Statut e-facture → ${einvoiceStatusLabels[einvoice_status]}` });
    } catch {
      toast({ title: "Erreur mise à jour", variant: "destructive" });
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteInvoice.mutateAsync(id);
      toast({ title: "Facture supprimée" });
    } catch {
      toast({ title: "Erreur suppression", variant: "destructive" });
    }
  };

  const [sendingReminders, setSendingReminders] = useState(false);

  const handleSendReminders = async () => {
    setSendingReminders(true);
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data, error } = await supabase.functions.invoke("invoice-reminders");
      if (error) throw error;
      const results = data?.results || [];
      const sent = results.filter((r: any) => r.status === "sent").length;
      const failed = results.filter((r: any) => r.status === "failed").length;
      const skipped = results.filter((r: any) => r.status === "skipped_no_email").length;
      const alreadySent = results.filter((r: any) => r.status === "already_sent").length;
      
      if (sent > 0) {
        toast({ title: `${sent} rappel(s) envoyé(s)`, description: [failed && `${failed} non envoyé(s), motif sur la facture`, skipped && `${skipped} client(s) sans email`].filter(Boolean).join(" • ") || undefined });
      } else if (failed > 0) {
        toast({ title: `${failed} rappel(s) non envoyé(s)`, description: "Le motif est indiqué sur chaque facture ; ils seront réessayés.", variant: "destructive" });
      } else if (alreadySent > 0) {
        toast({ title: "Rappels déjà envoyés", description: "Tous les rappels ont déjà été traités." });
      } else if (results.length === 0) {
        toast({ title: "Aucune facture en retard", description: "Toutes les factures sont à jour." });
      } else if (skipped > 0) {
        toast({ title: "Aucun rappel envoyé", description: `${skipped} client(s) sans adresse email`, variant: "destructive" });
      } else {
        toast({ title: "Aucun rappel à envoyer", description: "Les factures échues n'ont plus de solde à payer." });
      }
    } catch (err: any) {
      toast({ title: "Erreur rappels", description: err.message, variant: "destructive" });
    } finally {
      setSendingReminders(false);
    }
  };

  // Count overdue invoices for the badge
  const overdueCount = invoices.filter((i: any) => i.status === "sent" && i.due_date && new Date(i.due_date) <= new Date()).length;

  const totalDraft = invoices.filter((i: any) => i.status === "draft").reduce((s: number, i: any) => s + Number(i.total), 0);
  const totalSent = invoices.filter((i: any) => i.status === "sent").reduce((s: number, i: any) => s + Number(i.total), 0);
  const totalPaid = invoices.filter((i: any) => i.status === "paid").reduce((s: number, i: any) => s + Number(i.total), 0);

  const handlePoStatusChange = async (id: string, status: string) => {
    try {
      await updatePO.mutateAsync({ id, status });
      toast({ title: `BC marqué ${poStatusLabels[status]}` });
    } catch {
      toast({ title: "Erreur mise à jour", variant: "destructive" });
    }
  };

  const handleDeletePo = async (id: string) => {
    try {
      await deletePO.mutateAsync(id);
      toast({ title: "Bon de commande supprimé" });
    } catch {
      toast({ title: "Erreur suppression", variant: "destructive" });
    }
  };

  const handleExportPoPdf = async (po: any) => {
    try {
      const { supabase } = await import("@/integrations/supabase/client");
      const { data, error } = await supabase
        .from("purchase_order_lines")
        .select("*")
        .eq("purchase_order_id", po.id);
      if (error) throw error;

      let logoBase64: string | null = null;
      if (companyProfile?.logo_url) {
        try {
          const resp = await fetch(companyProfile.logo_url);
          const blob = await resp.blob();
          logoBase64 = await new Promise<string>((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result as string);
            reader.readAsDataURL(blob);
          });
        } catch { /* skip */ }
      }

      const supplierData = (suppliers as any[]).find((s: any) => s.id === po.supplier_id);
      await generatePurchaseOrderPdf(
        {
          po_number: po.po_number,
          issue_date: po.issue_date,
          validity_date: po.validity_date,
          subtotal: Number(po.subtotal),
          vat_amount: Number(po.vat_amount),
          total: Number(po.total),
          notes: po.notes,
          supplier: supplierData ? { company_name: supplierData.company_name, vat_number: supplierData.vat_number, address: supplierData.address, postal_code: supplierData.postal_code, city: supplierData.city } : null,
          purchase_order_lines: ((data as any[]) || []).map((l: any) => ({
            description: l.description,
            quantity: Number(l.quantity),
            unit_price: Number(l.unit_price),
            vat_rate: Number(l.vat_rate),
            line_total: Number(l.line_total),
          })),
        },
        { ...companyProfile, logoBase64 }
      );
    } catch (err: any) {
      toast({ title: "Erreur export PDF", description: err.message, variant: "destructive" });
    }
  };



  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Facturation</h1>
          <p className="text-sm text-muted-foreground">Gérez vos factures et bons de commande</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setPoDialogOpen(true)} className="gap-2">
            <ClipboardList className="h-4 w-4" /> Bon de commande
          </Button>
          <Button variant="outline" onClick={handleSendReminders} disabled={sendingReminders || overdueCount === 0} className="gap-2">
            <Bell className="h-4 w-4" />
            {sendingReminders ? "Envoi…" : `Rappels${overdueCount > 0 ? ` (${overdueCount})` : ""}`}
          </Button>
          <Button variant="outline" onClick={() => setManualDialogOpen(true)} className="gap-2">
            <PenLine className="h-4 w-4" /> Facture manuelle
          </Button>
          <Button onClick={() => setDialogOpen(true)} className="gap-2" disabled={Object.keys(uninvoicedByClient).length === 0}>
            <Plus className="h-4 w-4" /> Depuis prestations
          </Button>
        </div>
      </div>

      {/* Summary cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Brouillon</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{formatCurrency(totalDraft)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Envoyé / En attente</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold">{formatCurrency(totalSent)}</p></CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Payé</CardTitle></CardHeader>
          <CardContent><p className="text-2xl font-bold text-green-600">{formatCurrency(totalPaid)}</p></CardContent>
        </Card>
      </div>

      {/* Tabs: Invoices / Analytics */}
      <Tabs
        value={activeTab}
        onValueChange={(value) => setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          if (value === "invoices") next.delete("tab");
          else next.set("tab", value);
          return next;
        })}
      >
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="invoices">Factures</TabsTrigger>
          <TabsTrigger value="payments">Paiements</TabsTrigger>
          <TabsTrigger value="purchase_orders" className="gap-1">
            <ClipboardList className="h-4 w-4" /> Bons de commande
          </TabsTrigger>
          <TabsTrigger value="expenses" className="gap-1" disabled={isFreemium}>
            <Wallet className="h-4 w-4" /> Dépenses
            {isFreemium && <ProBadge className="ml-1" />}
          </TabsTrigger>
          <TabsTrigger value="analytics" className="gap-1" disabled={isFreemium}>
            <BarChart3 className="h-4 w-4" /> Analyse
            {isFreemium && <ProBadge className="ml-1" />}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="invoices" className="mt-4">
          <MonthlyBillingCalendar entries={entries as any[]} expenses={expenses as any[]} />
          {showDraftsOnly && (
            <div className="my-3 flex items-center justify-between gap-2">
              <h2 className="text-sm font-medium">Brouillons à envoyer — tous les mois ({visibleInvoices.length})</h2>
              <Button variant="outline" size="sm" onClick={() => setSearchParams((prev) => { const next = new URLSearchParams(prev); next.delete("status"); return next; })}>Toutes les factures</Button>
            </div>
          )}
          {isLoading ? (
            <div className="flex items-center justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
          ) : visibleInvoices.length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">Aucune facture. Créez-en une à partir de vos prestations.</CardContent></Card>
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N° Facture</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead>E-facture</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="w-[100px]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {visibleInvoices.map((inv: any) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono text-sm">
                        <span className="flex items-center gap-1.5">
                          {inv.invoice_number}
                          {(inv.status === "sent" || inv.status === "paid" || managedByOdoo(inv)) ? (
                            <Lock className="h-3.5 w-3.5 text-muted-foreground" />
                          ) : (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-6 w-6 text-muted-foreground hover:text-primary"
                              onClick={() => openEditNumber(inv)}
                              title="Modifier le numéro"
                            >
                              <PenLine className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </span>
                        {inv.reminder_error && inv.status === "sent" && <span className="block font-sans text-xs text-destructive">Rappel non envoyé : {inv.reminder_error}</span>}
                      </TableCell>
                      <TableCell>{inv.clients?.company_name || "—"}</TableCell>
                      <TableCell>{format(new Date(inv.issue_date), "dd/MM/yyyy")}</TableCell>
                      <TableCell>
                        <Select disabled={statusLockedByOdoo(inv)} value={inv.status} onValueChange={(v) => handleStatusChange(inv.id, v)}>
                          <SelectTrigger className="w-32 h-8 text-xs rounded-full border shadow-sm hover:shadow transition-shadow">
                            <span className="flex items-center gap-1.5">
                              <span className={`h-2 w-2 rounded-full ${statusDots[inv.status]}`} />
                              <span className={`font-medium`}>{inv.status.charAt(0).toUpperCase() + inv.status.slice(1)}</span>
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            {["draft", "sent", "paid", "cancelled"].map((s) => (
                              <SelectItem key={s} value={s} disabled={s === "draft" && odooAssumed && inv.status !== "draft"}>
                                <span className="flex items-center gap-1.5">
                                  <span className={`h-2 w-2 rounded-full ${statusDots[s]}`} />
                                  {s.charAt(0).toUpperCase() + s.slice(1)}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell>
                        {managedByOdoo(inv) ? <Badge variant="outline">Géré dans Odoo</Badge> : <Select value={inv.einvoice_status || "not_sent"} onValueChange={(v) => handleEinvoiceStatusChange(inv.id, v)}>
                          <SelectTrigger className="w-32 h-8 text-xs rounded-full border shadow-sm hover:shadow transition-shadow">
                            <span className="flex items-center gap-1.5">
                              <span className={`h-2 w-2 rounded-full ${einvoiceDots[inv.einvoice_status || "not_sent"]}`} />
                              <span className="font-medium">{einvoiceStatusLabels[inv.einvoice_status || "not_sent"]}</span>
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            {["not_sent", "queued", "sent", "delivered", "rejected"].map((s) => (
                              <SelectItem key={s} value={s}>
                                <span className="flex items-center gap-1.5">
                                  <span className={`h-2 w-2 rounded-full ${einvoiceDots[s]}`} />
                                  {einvoiceStatusLabels[s]}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>}
                      </TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(Number(inv.total))}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary" onClick={() => setPreviewInvoiceId(inv.id)} title="Aperçu">
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => handleExportPdf(inv.id)} title={`Télécharger la facture ${inv.invoice_number} en PDF`} aria-label={`Télécharger la facture ${inv.invoice_number} en PDF`}>
                            <Download className="h-4 w-4" /> PDF
                          </Button>
                          {!managedByOdoo(inv) && <><Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary" onClick={() => handleExportUbl(inv.id)} title="UBL XML (EN 16931)">
                            <FileCode className="h-4 w-4" />
                          </Button>
                          <PeppolSendButton
                            invoiceId={inv.id}
                            invoiceNumber={inv.invoice_number}
                            invoiceStatus={inv.status}
                            einvoiceStatus={inv.einvoice_status}
                            clientName={inv.clients?.company_name || "—"}
                            clientPeppolCapable={inv.clients?.peppol_capable ?? null}
                            clientParticipantId={inv.clients?.peppol_participant_id ?? null}
                          />
                          <PeppolHistoryButton invoiceId={inv.id} invoiceNumber={inv.invoice_number} /></>}
                          <OdooInvoiceButton invoice={inv} />
                          {(inv.status === "sent" || inv.status === "paid") && (
                            <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive" onClick={() => setCreditNoteInvoiceId(inv.id)} title="Note de crédit">
                              <FileX className="h-4 w-4" />
                            </Button>
                          )}
                          {inv.status !== "sent" && inv.status !== "paid" && !inv.odoo_move_id && (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Supprimer la facture ?</AlertDialogTitle>
                                  <AlertDialogDescription>Ceci supprimera définitivement {inv.invoice_number}.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDelete(inv.id)}>Supprimer</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
           )}

          {/* Credit Notes */}
          {(creditNotes as any[]).length > 0 && (
            <Card className="mt-4">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2">
                  <FileX className="h-4 w-4" /> Notes de crédit
                </CardTitle>
              </CardHeader>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N° Note</TableHead>
                    <TableHead>Facture liée</TableHead>
                    <TableHead>Client</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Statut</TableHead>
                     <TableHead className="text-right">Total</TableHead>
                     <TableHead className="w-[50px]" />
                   </TableRow>
                 </TableHeader>
                <TableBody>
                  {(creditNotes as any[]).map((cn: any) => (
                    <TableRow key={cn.id}>
                      <TableCell className="font-mono text-sm">{cn.credit_note_number}</TableCell>
                      <TableCell className="text-sm">{cn.invoices?.invoice_number || "—"}</TableCell>
                      <TableCell>{cn.invoices?.clients?.company_name || "—"}</TableCell>
                      <TableCell>{format(new Date(cn.issue_date), "dd/MM/yyyy")}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="bg-red-50 text-red-700 text-xs">{cn.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right font-medium text-destructive">-{formatCurrency(Number(cn.total))}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary" onClick={() => handleExportCreditNotePdf(cn)} title="Télécharger PDF">
                          <Download className="h-4 w-4" />
                        </Button>
                      </TableCell>
                     </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="purchase_orders" className="mt-4">
          {poLoading ? (
            <div className="flex items-center justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>
          ) : (purchaseOrders as any[]).length === 0 ? (
            <Card><CardContent className="py-12 text-center text-muted-foreground">Aucun bon de commande. Créez-en un avec le bouton ci-dessus.</CardContent></Card>
          ) : (
            <Card>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>N° BC</TableHead>
                    <TableHead>Fournisseur</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Livraison souhaitée</TableHead>
                    <TableHead>Statut</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="w-[120px]" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(purchaseOrders as any[]).map((po: any) => (
                    <TableRow key={po.id}>
                      <TableCell className="font-mono text-sm">{po.po_number}</TableCell>
                      <TableCell>{po.suppliers?.company_name || "—"}</TableCell>
                      <TableCell>{format(new Date(po.issue_date), "dd/MM/yyyy")}</TableCell>
                      <TableCell>{po.validity_date ? format(new Date(po.validity_date), "dd/MM/yyyy") : "—"}</TableCell>
                      <TableCell>
                        <Select value={po.status} onValueChange={(v) => handlePoStatusChange(po.id, v)} disabled={po.status === "received"}>
                          <SelectTrigger className="w-32 h-8 text-xs rounded-full border shadow-sm">
                            <span className="flex items-center gap-1.5">
                              <span className={`h-2 w-2 rounded-full ${poStatusDots[po.status]}`} />
                              <span className="font-medium">{poStatusLabels[po.status]}</span>
                            </span>
                          </SelectTrigger>
                          <SelectContent>
                            {["draft", "sent", "confirmed", "received", "cancelled"].map((s) => (
                              <SelectItem key={s} value={s}>
                                <span className="flex items-center gap-1.5">
                                  <span className={`h-2 w-2 rounded-full ${poStatusDots[s]}`} />
                                  {poStatusLabels[s]}
                                </span>
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </TableCell>
                      <TableCell className="text-right font-medium">{formatCurrency(Number(po.total))}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-primary" onClick={() => handleExportPoPdf(po)} title="Télécharger PDF">
                            <Download className="h-4 w-4" />
                          </Button>
                          {po.status !== "received" && (
                            <AlertDialog>
                              <AlertDialogTrigger asChild>
                                <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                              </AlertDialogTrigger>
                              <AlertDialogContent>
                                <AlertDialogHeader>
                                  <AlertDialogTitle>Supprimer le bon de commande ?</AlertDialogTitle>
                                  <AlertDialogDescription>Ceci supprimera définitivement {po.po_number}.</AlertDialogDescription>
                                </AlertDialogHeader>
                                <AlertDialogFooter>
                                  <AlertDialogCancel>Annuler</AlertDialogCancel>
                                  <AlertDialogAction onClick={() => handleDeletePo(po.id)}>Supprimer</AlertDialogAction>
                                </AlertDialogFooter>
                              </AlertDialogContent>
                            </AlertDialog>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="expenses" className="mt-4">
          <FeatureGate requiredPlan="pro">
            <ExpensesTab />
          </FeatureGate>
        </TabsContent>

        <TabsContent value="analytics" className="mt-4">
          <FeatureGate requiredPlan="pro">
            <BillingAnalytics invoices={invoices} timeEntries={entries as any[]} expenses={expenses as any[]} />
          </FeatureGate>
        </TabsContent>

        <TabsContent value="payments" className="mt-4">
          <ClientPaymentsSection clients={clients} invoices={invoices as any[]} />
        </TabsContent>
      </Tabs>

      {/* Create invoice dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Créer une facture depuis les prestations</DialogTitle></DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Client</Label>
              <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                <SelectTrigger><SelectValue placeholder="Sélectionner un client avec des prestations ou frais à facturer" /></SelectTrigger>
                <SelectContent>
                  {Object.entries(uninvoicedByClient).map(([cid, c]) => (
                    <SelectItem key={cid} value={cid}>
                      {c.name} — {formatCurrency(c.total)} ({c.entries.length} prestations · {c.expenseCount} frais)
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {selectedClientId && (
              <>
                <div className="flex items-start justify-between gap-3 rounded-md border p-3 bg-muted/40">
                  <div className="space-y-0.5">
                    <Label htmlFor="group-by-cat" className="text-sm font-medium cursor-pointer">
                      Regrouper par catégorie de mandat
                    </Label>
                    <p className="text-xs text-muted-foreground">
                      Une seule ligne par catégorie au lieu d'une par prestation.
                    </p>
                  </div>
                  <Switch id="group-by-cat" checked={groupByCategory} onCheckedChange={toggleGroupBy} />
                </div>

                <div className="border rounded-md divide-y max-h-48 overflow-auto">
                  {groupByCategory
                    ? timeLines.map((l, i) => (
                        <div key={i} className="flex items-center justify-between p-2 text-sm">
                          <div className="flex-1 min-w-0">
                            <span className="truncate font-medium">{l.description}</span>
                          </div>
                          <span className="shrink-0 ml-2 font-mono text-xs">
                            {l.quantity.toFixed(1)}h · {formatCurrency(l.line_total)}
                          </span>
                        </div>
                      ))
                    : selectedEntries.map((e: any) => (
                        <div key={e.id} className="flex items-center justify-between p-2 text-sm">
                          <div className="flex-1 min-w-0">
                            <span className="truncate">{sourceDescription(e.description || "Prestation", e.client_id, selectedClientId, clients)}</span>
                            <span className="text-xs text-muted-foreground ml-2">{format(new Date(e.date), "dd/MM")}</span>
                          </div>
                          <span className="shrink-0 ml-2 font-mono text-xs">
                            {(e.duration_minutes / 60).toFixed(1)}h × €{e.hourly_rate}
                          </span>
                        </div>
                      ))}
                </div>
                {missingRates > 0 && (
                  <p className="text-xs text-destructive">
                    {missingRates} prestation(s) sans tarif horaire ne seront pas facturées. Complétez leur tarif dans Prestations.
                  </p>
                )}
                {rebillableExpenses.length > 0 && (
                  <div className="border rounded-md p-2 space-y-1">
                    <p className="text-sm font-medium">Frais à refacturer</p>
                    {rebillableExpenses.map((x: any) => {
                      const l = expenseLine(x);
                      return (
                        <label key={x.id} className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                          <span className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={!excludedExpenseIds.has(x.id)}
                              onChange={(ev) => {
                                const n = new Set(excludedExpenseIds);
                                if (ev.target.checked) n.delete(x.id); else n.add(x.id);
                                setExcludedExpenseIds(n);
                              }}
                            />
                            <span className="truncate">{sourceDescription(x.description || x.category, x.client_id, selectedClientId, clients)}</span>
                            <span className="text-xs text-muted-foreground">{format(new Date(x.expense_date), "dd/MM")}</span>
                            {x.document_path && (
                              <button
                                type="button"
                                title={x.document_name || "Pièce justificative"}
                                className="text-muted-foreground hover:text-foreground"
                                onClick={async (ev) => {
                                  ev.preventDefault();
                                  const { data } = await supabase.storage.from("expense-documents").createSignedUrl(x.document_path, 300);
                                  if (data?.signedUrl) window.open(data.signedUrl, "_blank");
                                }}
                              >
                                <Paperclip className="h-3 w-3" />
                              </button>
                            )}
                          </span>
                          <span className="font-mono text-xs shrink-0">{formatCurrency(l.line_total)} · TVA {l.vat_rate}%</span>
                        </label>
                      );
                    })}
                  </div>
                )}
                {openAdvances.length > 0 && (
                  <div className="border rounded-md p-2 space-y-1">
                    <p className="text-sm font-medium">Acomptes à déduire</p>
                    {openAdvances.map((a: any) => (
                      <label key={a.id} className="flex items-center justify-between gap-2 text-sm cursor-pointer">
                        <span className="flex items-center gap-2">
                          <input type="checkbox" checked={!excludedAdvanceIds.has(a.id)} onChange={(ev) => {
                            const n = new Set(excludedAdvanceIds); if (ev.target.checked) n.delete(a.id); else n.add(a.id); setExcludedAdvanceIds(n);
                          }} />
                          Facture {a.invoice_number}
                        </span>
                        <span className="font-mono text-xs">−{formatCurrency(a.remaining)} HTVA</span>
                      </label>
                    ))}
                    {deduction.excess > 0 && (
                      <p className="text-xs text-destructive">L'acompte dépasse cette facture de {formatCurrency(deduction.excess)} HTVA : établissez une note de crédit sur la facture d'acompte pour ce solde.</p>
                    )}
                  </div>
                )}
                <QuickRebillableExpenseForm clientId={selectedClientId} />
                <div className="space-y-1 text-sm">
                  <div className="flex justify-between"><span className="text-muted-foreground">Sous-total</span><span>{formatCurrency(subtotal)}</span></div>
                  <div className="flex justify-between"><span className="text-muted-foreground">TVA</span><span>{formatCurrency(vatAmount)}</span></div>
                  <div className="flex justify-between font-bold border-t pt-1"><span>Total</span><span>{formatCurrency(total)}</span></div>
                </div>
                <div className="flex gap-2 pt-2">
                  <Button onClick={handleCreateInvoice} disabled={createInvoice.isPending || !hasSelectedItems} className="gap-2">
                    <Receipt className="h-4 w-4" /> {createInvoice.isPending ? "Création…" : "Créer la facture"}
                  </Button>
                  <Button variant="outline" onClick={() => setDialogOpen(false)}>Annuler</Button>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <ManualInvoiceDialog open={manualDialogOpen} onOpenChange={setManualDialogOpen} />
      <InvoicePreviewDialog
        open={!!previewInvoiceId}
        onOpenChange={(open) => { if (!open) setPreviewInvoiceId(null); }}
        invoiceId={previewInvoiceId}
        companyProfile={companyProfile}
      />
      <CreditNoteDialog
        open={!!creditNoteInvoiceId}
        onOpenChange={(open) => { if (!open) setCreditNoteInvoiceId(null); }}
        invoiceId={creditNoteInvoiceId}
      />
      <PurchaseOrderDialog open={poDialogOpen} onOpenChange={setPoDialogOpen} />

      <InvoiceNumberEditDialog
        open={!!editNumberInvoice}
        originalNumber={editNumberInvoice?.current ?? ""}
        otherInvoiceNumbers={(invoices as any[])
          .filter((i) => i.id !== editNumberInvoice?.id)
          .map((i) => i.invoice_number)
          .filter(Boolean)}
        saving={savingNumber}
        onClose={() => setEditNumberInvoice(null)}
        onSave={async (next) => {
          setEditNumberValue(next);
          await handleSaveInvoiceNumber(next);
        }}
      />
      {zeroVatInvoiceId && (
        <ZeroVatReasonDialog key={zeroVatInvoiceId} invoiceId={zeroVatInvoiceId} onClose={() => setZeroVatInvoiceId(null)} onSaved={() => void handleExportUbl(zeroVatInvoiceId)} />
      )}
    </div>
  );
}
