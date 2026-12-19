import { isDone } from "@/lib/deadlineStatus";
import { useMemo, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useClients } from "@/hooks/useClients";
import { useDeadlines } from "@/hooks/useDeadlines";
import { useInvoices } from "@/hooks/useInvoices";
import { useExpenses } from "@/hooks/useExpenses";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useSubscription } from "@/hooks/useSubscription";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Users, FileText, CalendarClock, Plus, AlertTriangle, Cake, Layers, TrendingUp, Wallet, Receipt, BarChart3, Lock, Sparkles } from "lucide-react";
import { ProBadge } from "@/components/ProBadge";
import { UpgradeModal, useUpgradeModal } from "@/components/UpgradeModal";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { DeadlineCharts } from "@/components/DeadlineCharts";
import { format, isBefore, startOfDay, addDays, differenceInYears, setYear } from "date-fns";
import { parseLocalDate } from "@/lib/utils";
import { usePageMeta } from "@/hooks/usePageMeta";
import { DraftInvoiceAlert } from "@/components/DraftInvoiceAlert";
import { DueAdvanceAlert } from "@/components/DueAdvanceAlert";
import { useOdooTransmissions } from "@/hooks/useOdooTransmissions";
import { OdooSentAlert, OdooTransmissionHistory } from "@/components/OdooTransmissionCenter";
import { useClientPayments } from "@/hooks/useClientPayments";
import { useCreditNotes } from "@/hooks/useCreditNotes";

function getUpcomingBirthdays(clients: any[], daysAhead = 30) {
  const today = startOfDay(new Date());
  const end = addDays(today, daysAhead);
  const currentYear = today.getFullYear();

  return clients
    .filter((c) => c.date_of_birth && c.status === "active")
    .map((c) => {
      const dob = new Date(c.date_of_birth);
      let nextBirthday = setYear(dob, currentYear);
      if (isBefore(nextBirthday, today)) {
        nextBirthday = setYear(dob, currentYear + 1);
      }
      const turningAge = differenceInYears(nextBirthday, dob);
      return { ...c, nextBirthday, turningAge };
    })
    .filter((c) => !isBefore(end, c.nextBirthday) && !isBefore(c.nextBirthday, today))
    .sort((a, b) => a.nextBirthday.getTime() - b.nextBirthday.getTime());
}

const categoryLabels: Record<string, string> = {
  vat_return: "VAT Return",
  income_tax: "Income Tax",
  corporate_tax: "Corporate Tax",
  annual_accounts: "Annual Accounts",
  payroll: "Payroll",
  social_contributions: "Social Contributions",
  advance_payment: "Advance Payment",
  other: "Other",
};

export default function Dashboard() {
  usePageMeta({ title: "Tableau de bord — NexusFlow", description: "Vue d'ensemble de votre cabinet comptable." });
  const { data: clients = [], isLoading } = useClients();
  const { data: deadlines = [] } = useDeadlines();
  const { data: invoices = [] } = useInvoices();
  const { data: odooTransmissions = [], isLoading: transmissionsLoading, isError: transmissionsError, refetch: refreshTransmissions } = useOdooTransmissions();
  const { data: clientPayments = [] } = useClientPayments();
  const { data: creditNotes = [] } = useCreditNotes();
  const { data: expenses = [] } = useExpenses();
  const { data: companyProfile, isLoading: profileLoading } = useCompanyProfile();
  const { isFreemium, isPro, isTrialing, trialDaysLeft, clientLimit } = useSubscription();
  const navigate = useNavigate();
  const upgradeModal = useUpgradeModal();

  useEffect(() => {
    if (!profileLoading && companyProfile === null) {
      navigate("/onboarding", { replace: true });
    }
  }, [profileLoading, companyProfile, navigate]);

  const totalClients = clients.length;
  const activeClients = clients.filter((c) => c.status === "active").length;
  const today = startOfDay(new Date());
  const upcoming = deadlines
    .filter((d: any) => !isDone(d.status) && !isBefore(parseLocalDate(d.due_date), today))
    .slice(0, 5);
  const overdueCount = deadlines.filter((d: any) =>
    isBefore(parseLocalDate(d.due_date), today) && !isDone(d.status)
  ).length;

  const upcomingBirthdays = getUpcomingBirthdays(clients);

  // Financial KPIs
  const financialKpis = useMemo(() => {
    const paidInvoices = (invoices as any[]).filter((i) => i.status === "paid");
    const allNonCancelled = (invoices as any[]).filter((i) => i.status !== "cancelled");
    const totalRevenue = paidInvoices.reduce((s: number, i: any) => s + Number(i.total), 0);
    const totalInvoiced = allNonCancelled.reduce((s: number, i: any) => s + Number(i.total), 0);
    const totalExpenses = (expenses as any[]).reduce((s: number, e: any) => s + Number(e.amount), 0);
    const recoveryRate = totalInvoiced > 0 ? (totalRevenue / totalInvoiced) * 100 : 0;
    return { totalRevenue, totalExpenses, netResult: totalRevenue - totalExpenses, recoveryRate };
  }, [invoices, expenses]);

  // Group upcoming (non-completed) deadlines by obligation type name
  const groupedByObligation = useMemo(() => {
    const pending = deadlines.filter(
      (d: any) => !isDone(d.status) && !isBefore(addDays(today, 60), parseLocalDate(d.due_date))
        && !isBefore(parseLocalDate(d.due_date), addDays(today, -1))
    );
    const groups: Record<string, { label: string; category: string; deadlines: any[] }> = {};
    for (const d of pending as any[]) {
      const key = d.obligation_type_id || `cat_${d.category}`;
      if (!groups[key]) {
        const label = d.obligation_types?.name || categoryLabels[d.category] || d.category;
        groups[key] = { label, category: d.category, deadlines: [] };
      }
      groups[key].deadlines.push(d);
    }
    return Object.values(groups).sort((a, b) => {
      const aNext = a.deadlines[0]?.due_date || "";
      const bNext = b.deadlines[0]?.due_date || "";
      return aNext.localeCompare(bNext);
    });
  }, [deadlines, today]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="text-sm text-muted-foreground">Your NexusFlow overview</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate("/deadlines")} className="gap-2">
            <CalendarClock className="h-4 w-4" /> Deadlines
          </Button>
          {clients.length >= clientLimit ? (
            <Button onClick={() => isFreemium ? upgradeModal.show() : navigate("/pricing")} className="gap-2">
              <Lock className="h-4 w-4" /> {isFreemium ? "Limite atteinte — Passer au Pro" : "Limite de 35 clients — Offre Entreprise"}
            </Button>
          ) : (
            <Button onClick={() => navigate("/clients/new")} className="gap-2">
              <Plus className="h-4 w-4" /> Add client
            </Button>
          )}
        </div>
      </div>

      <DraftInvoiceAlert invoices={invoices} />
      <DueAdvanceAlert invoices={invoices} payments={clientPayments} creditNotes={creditNotes as any[]} clients={clients} />
      <OdooSentAlert transmissions={odooTransmissions} />

      {isTrialing && (
        <Alert className="border-primary/30 bg-primary/5">
          <Sparkles className="h-4 w-4 text-primary" />
          <AlertDescription className="flex items-center justify-between">
            <span>Vous êtes en période d'essai Pro — il vous reste <strong>{trialDaysLeft} jour{trialDaysLeft > 1 ? "s" : ""}</strong>.</span>
            <Button variant="outline" size="sm" onClick={() => navigate("/settings")}>Gérer l'abonnement</Button>
          </AlertDescription>
        </Alert>
      )}

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Clients</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{isLoading ? "–" : totalClients}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Clients</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{isLoading ? "–" : activeClients}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Upcoming Deadlines</CardTitle>
            <CalendarClock className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold">{upcoming.length}</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Overdue</CardTitle>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <p className="text-3xl font-bold text-destructive">{overdueCount}</p>
          </CardContent>
        </Card>
      </div>

      {/* Financial KPIs — Pro only */}
      {isPro ? (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <Card className="border-primary/20">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Chiffre d'affaires</CardTitle>
                <TrendingUp className="h-4 w-4 text-primary" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">€{financialKpis.totalRevenue.toFixed(0)}</p>
                <p className="text-xs text-muted-foreground mt-1">Factures payées</p>
              </CardContent>
            </Card>
            <Card className="border-primary/20">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Dépenses</CardTitle>
                <Wallet className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">€{financialKpis.totalExpenses.toFixed(0)}</p>
                <p className="text-xs text-muted-foreground mt-1">Total charges</p>
              </CardContent>
            </Card>
            <Card className="border-primary/20">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Résultat net</CardTitle>
                <BarChart3 className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className={`text-3xl font-bold ${financialKpis.netResult >= 0 ? "text-green-600" : "text-destructive"}`}>
                  €{financialKpis.netResult.toFixed(0)}
                </p>
                <p className="text-xs text-muted-foreground mt-1">CA − Dépenses</p>
              </CardContent>
            </Card>
            <Card className="border-primary/20">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">Recouvrement</CardTitle>
                <Receipt className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <p className="text-3xl font-bold">{financialKpis.recoveryRate.toFixed(1)}%</p>
                <p className="text-xs text-muted-foreground mt-1">Payé / Facturé</p>
              </CardContent>
            </Card>
          </div>

          {/* Charts */}
          <DeadlineCharts deadlines={deadlines} />
        </>
      ) : (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center gap-3 py-10 text-center">
            <div className="rounded-full bg-primary/10 p-3">
              <Lock className="h-6 w-6 text-muted-foreground" />
            </div>
            <div className="flex items-center gap-2">
              <h3 className="text-base font-semibold">Analyse financière</h3>
              <ProBadge />
            </div>
            <p className="text-sm text-muted-foreground max-w-sm">
              Les KPIs financiers et graphiques sont disponibles avec le plan Pro.
            </p>
            <Button className="gap-2" size="sm" onClick={upgradeModal.show}>
              <Sparkles className="h-4 w-4" /> Passer au Pro
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Deadlines grouped by obligation type */}
      {groupedByObligation.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Layers className="h-4 w-4" /> Deadlines by Obligation Type
              <Badge variant="secondary" className="ml-auto text-xs font-normal">Next 60 days</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {groupedByObligation.map((group) => (
              <div key={group.label}>
                <div className="flex items-center gap-2 mb-2">
                  <h3 className="text-sm font-semibold">{group.label}</h3>
                  <Badge variant="outline" className="text-xs">{group.deadlines.length}</Badge>
                </div>
                <div className="space-y-1.5">
                  {group.deadlines.slice(0, 5).map((d: any) => {
                    const dueDate = parseLocalDate(d.due_date);
                    const isOverdue = isBefore(dueDate, today);
                    return (
                      <div
                        key={d.id}
                        className="flex items-center justify-between rounded-md border p-2.5 text-sm cursor-pointer hover:bg-muted/50 transition-colors"
                        onClick={() => navigate("/deadlines")}
                      >
                        <div className="flex-1 min-w-0">
                          <span className="font-medium">{d.title}</span>
                          {d.clients?.company_name && (
                            <span className="text-muted-foreground ml-2">— {d.clients.company_name}</span>
                          )}
                        </div>
                        <div className="flex items-center gap-2 shrink-0 ml-2">
                          <Badge
                            variant={isOverdue ? "destructive" : "outline"}
                            className="text-xs"
                          >
                            {format(dueDate, "dd MMM")}
                          </Badge>
                          <Badge variant="secondary" className="text-xs capitalize">
                            {d.status.replace("_", " ")}
                          </Badge>
                        </div>
                      </div>
                    );
                  })}
                  {group.deadlines.length > 5 && (
                    <p className="text-xs text-muted-foreground pl-2">
                      +{group.deadlines.length - 5} more
                    </p>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {upcomingBirthdays.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Cake className="h-4 w-4" /> Upcoming Birthdays
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {upcomingBirthdays.map((c: any) => (
                <div
                  key={c.id}
                  className="flex items-center justify-between rounded-md border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => navigate(`/clients/${c.id}`)}
                >
                  <div>
                    <p className="font-medium">{c.company_name}</p>
                    <p className="text-sm text-muted-foreground">
                      {format(c.nextBirthday, "dd MMM")} — turning {c.turningAge}
                    </p>
                  </div>
                  <Badge variant="outline">🎂</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {upcoming.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Upcoming Deadlines</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {upcoming.map((d: any) => (
                <div
                  key={d.id}
                  className="flex items-center justify-between rounded-md border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => navigate("/deadlines")}
                >
                  <div>
                    <p className="font-medium">{d.title}</p>
                    <p className="text-sm text-muted-foreground">
                      {d.clients?.company_name && `${d.clients.company_name} • `}
                      Due {format(parseLocalDate(d.due_date), "dd MMM yyyy")}
                    </p>
                  </div>
                  <Badge variant="outline">{d.category.replace("_", " ")}</Badge>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {clients.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Recently added clients</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {clients.slice(0, 5).map((client) => (
                <div
                  key={client.id}
                  className="flex items-center justify-between rounded-md border p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                  onClick={() => navigate(`/clients/${client.id}`)}
                >
                  <div>
                    <p className="font-medium">{client.company_name}</p>
                    <p className="text-sm text-muted-foreground">{client.vat_number || "No VAT number"}</p>
                  </div>
                  <span className={`text-xs rounded-full px-2 py-0.5 ${client.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>
                    {client.status}
                  </span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
      {transmissionsError ? (
        <Alert variant="destructive">
          <AlertDescription className="flex flex-wrap items-center justify-between gap-3">
            Historique Odoo indisponible.
            <Button variant="outline" size="sm" onClick={() => refreshTransmissions()}>Réessayer</Button>
          </AlertDescription>
        </Alert>
      ) : (
        <OdooTransmissionHistory transmissions={odooTransmissions} loading={transmissionsLoading} />
      )}
      <UpgradeModal open={upgradeModal.open} onOpenChange={upgradeModal.setOpen} />
    </div>
  );
}
