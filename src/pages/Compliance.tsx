import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Shield, AlertTriangle, CheckCircle2, Clock, Bell, ExternalLink, ClipboardCheck, Settings2, FileDown, RefreshCw } from "lucide-react";
import { useGenerateComplianceReminders } from "@/hooks/useComplianceReminders";
import { useToast } from "@/hooks/use-toast";
import { useUserRole } from "@/hooks/useUserRole";
import { useUserPreference } from "@/hooks/useUserPreference";
import { canApproveTime } from "@/lib/roles";
import { AmlAssessmentDialog, RISK_LABEL } from "@/components/compliance/AmlAssessmentDialog";
import { AmlAnswers, DEFAULT_REVIEW_YEARS, ReviewYears, RiskLevel, gdprDueDate, nextReviewDate } from "@/lib/compliance/riskScore";
import { exportRegisterCsv, exportRegisterPdf, RegisterRow } from "@/lib/compliance/exportRegister";
type Row = {
  id: string;
  type: "KYC" | "AML Review" | "Data Retention" | "GDPR Request";
  clientId: string;
  clientName: string;
  label: string;
  dueDate: string | null;
  status: "ok" | "due_soon" | "overdue" | "pending" | "completed";
  meta?: string;
  owner?: string;
};

const STATUS_BADGE: Record<Row["status"], { variant: any; label: string; icon: any }> = {
  ok: { variant: "secondary", label: "OK", icon: CheckCircle2 },
  due_soon: { variant: "default", label: "À venir (30j)", icon: Clock },
  overdue: { variant: "destructive", label: "En retard", icon: AlertTriangle },
  pending: { variant: "default", label: "En cours", icon: Clock },
  completed: { variant: "secondary", label: "Terminée", icon: CheckCircle2 },
};

function daysUntil(date: string | null): number | null {
  if (!date) return null;
  const diff = new Date(date).getTime() - Date.now();
  return Math.floor(diff / 86400000);
}

function computeStatus(date: string | null): Row["status"] {
  const d = daysUntil(date);
  if (d === null) return "ok";
  if (d < 0) return "overdue";
  if (d <= 30) return "due_soon";
  return "ok";
}

type QueueItem = {
  clientId: string; clientName: string; ownerId: string; owner: string;
  reasons: string[]; urgency: number; risk: RiskLevel | null; prefill: AmlAnswers;
  lastAssessment: any | null;
};

const HIGH_RISK_SECTORS = ["41", "43", "55", "56", "68", "47.77", "64.99", "66.12"];

export default function Compliance() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const generateReminders = useGenerateComplianceReminders();
  const { data: role } = useUserRole();
  const canApprove = canApproveTime(role);
  const [reviewYears, setReviewYears] = useUserPreference<ReviewYears>("aml_review_years", DEFAULT_REVIEW_YEARS);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");
  const [assessing, setAssessing] = useState<QueueItem | null>(null);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const { data, isLoading } = useQuery({
    queryKey: ["compliance_overview", user?.id],
    enabled: !!user,
    queryFn: async () => {
      // RLS scopes rows: own data, plus collaborators' data for firm owners/admins/partners.
      const [clientsRes, complianceRes, kycRes, gdprRes, amlRes, uboRes, profRes] = await Promise.all([
        supabase.from("clients").select("id, company_name, created_by, country, nace_codes").eq("is_test_data", false),
        supabase.from("client_compliance").select("*"),
        supabase.from("kyc_documents").select("*"),
        supabase.from("gdpr_data_requests").select("*"),
        supabase.from("aml_assessments").select("*").order("assessment_date", { ascending: false }),
        supabase.from("ubo_records").select("client_id, verification_status"),
        supabase.from("profiles").select("user_id, full_name"),
      ]);
      for (const r of [clientsRes, complianceRes, kycRes, gdprRes, amlRes]) if (r.error) throw r.error;
      const clients = clientsRes.data || [];
      const names = new Map((profRes.data || []).map((p) => [p.user_id, p.full_name || "—"]));
      const ownerName = (id: string) => (id === user!.id ? "Moi" : names.get(id) || "Collaborateur");
      const clientMap = new Map(clients.map((c) => [c.id, c]));
      const out: Row[] = [];

      for (const c of complianceRes.data || []) {
        const cl = clientMap.get(c.client_id);
        if (!cl) continue;
        if (c.next_review_date) {
          out.push({ id: `aml-${c.id}`, type: "AML Review", clientId: c.client_id, clientName: cl.company_name, owner: ownerName(cl.created_by),
            label: `Réévaluation AML (risque ${RISK_LABEL[c.aml_risk as RiskLevel] ?? c.aml_risk})`, dueDate: c.next_review_date,
            status: computeStatus(c.next_review_date), meta: `KYC: ${c.kyc_status}` });
        }
        if (c.retention_expiry_date) {
          out.push({ id: `ret-${c.id}`, type: "Data Retention", clientId: c.client_id, clientName: cl.company_name, owner: ownerName(cl.created_by),
            label: "Fin de rétention GDPR — anonymiser ou archiver", dueDate: c.retention_expiry_date, status: computeStatus(c.retention_expiry_date) });
        }
      }
      for (const k of kycRes.data || []) {
        const cl = clientMap.get(k.client_id);
        if (!k.expiry_date || !cl) continue;
        out.push({ id: `kyc-${k.id}`, type: "KYC", clientId: k.client_id, clientName: cl.company_name, owner: ownerName(cl.created_by),
          label: `${k.document_type.replace(/_/g, " ")}${k.reference ? ` (${k.reference})` : ""}`, dueDate: k.expiry_date, status: computeStatus(k.expiry_date) });
      }
      for (const g of gdprRes.data || []) {
        const cl = clientMap.get(g.client_id);
        if (!cl) continue;
        const done = g.status === "completed";
        const due = g.completion_date || gdprDueDate(g.request_date);
        out.push({ id: `gdpr-${g.id}`, type: "GDPR Request", clientId: g.client_id, clientName: cl.company_name, owner: ownerName(cl.created_by),
          label: `Demande ${g.request_type}`, dueDate: due, status: done ? "completed" : computeStatus(due) === "ok" ? "pending" : computeStatus(due),
          meta: `Reçue le ${new Date(g.request_date).toLocaleDateString("fr-BE")} — réponse légale sous 30 j` });
      }
      out.sort((a, b) => (a.dueDate ? +new Date(a.dueDate) : Infinity) - (b.dueDate ? +new Date(b.dueDate) : Infinity));

      // Assessment queue
      const compByClient = new Map((complianceRes.data || []).map((c) => [c.client_id, c]));
      const lastAml = new Map<string, any>();
      for (const a of amlRes.data || []) if (!lastAml.has(a.client_id)) lastAml.set(a.client_id, a);
      const kycExpired = new Set((kycRes.data || []).filter((k) => k.expiry_date && daysUntil(k.expiry_date)! < 0).map((k) => k.client_id));
      const ubos = new Map<string, string[]>();
      for (const u of uboRes.data || []) ubos.set(u.client_id, [...(ubos.get(u.client_id) || []), u.verification_status]);

      const queue: QueueItem[] = [];
      for (const cl of clients) {
        const comp = compByClient.get(cl.id);
        const last = lastAml.get(cl.id);
        const reasons: string[] = [];
        let urgency = 0;
        const d = daysUntil(comp?.next_review_date ?? last?.next_review_date ?? null);
        if (!last) { reasons.push("Jamais évalué"); urgency = Math.max(urgency, 3); }
        else if (d !== null && d < 0) { reasons.push(`Revue échue (${-d} j)`); urgency = Math.max(urgency, 4); }
        else if (d !== null && d <= 30) { reasons.push(`Revue dans ${d} j`); urgency = Math.max(urgency, 2); }
        if (last && !last.approved_at) { reasons.push("Validation associé en attente"); urgency = Math.max(urgency, 3); }
        if (kycExpired.has(cl.id)) { reasons.push("KYC expiré"); urgency = Math.max(urgency, 3); }
        const u = ubos.get(cl.id);
        if (!u || u.length === 0) { reasons.push("UBO non renseigné"); urgency = Math.max(urgency, 1); }
        if (reasons.length === 0) continue;
        const prefill: AmlAnswers = { ...(last?.answers || {}) };
        if (prefill.pep === undefined && comp?.pep_status != null) prefill.pep = comp.pep_status;
        if (prefill.ubo_verified === undefined && u?.length) prefill.ubo_verified = u.every((s) => s === "verified");
        if (prefill.sensitive_sector === undefined && cl.nace_codes?.length)
          prefill.sensitive_sector = cl.nace_codes.some((n: string) => HIGH_RISK_SECTORS.some((h) => n.startsWith(h)));
        queue.push({ clientId: cl.id, clientName: cl.company_name, ownerId: cl.created_by, owner: ownerName(cl.created_by),
          reasons, urgency, risk: (last?.overall_risk as RiskLevel) ?? (comp?.aml_risk as RiskLevel) ?? null, prefill, lastAssessment: last ?? null });
      }
      queue.sort((a, b) => b.urgency - a.urgency || a.clientName.localeCompare(b.clientName));

      const register: RegisterRow[] = (amlRes.data || []).map((a) => {
        const cl = clientMap.get(a.client_id);
        return { client: cl?.company_name || "—", date: a.assessment_date, assessor: ownerName(a.created_by),
          risk: RISK_LABEL[a.overall_risk as RiskLevel] ?? a.overall_risk, score: a.score, nextReview: a.next_review_date,
          approved: a.approved_at ? `${names.get(a.approved_by) || "Associé"} ${new Date(a.approved_at).toLocaleDateString("fr-BE")}` : "En attente",
          answers: (a.answers as Record<string, boolean>) || {}, notes: a.assessor_notes };
      });
      return { rows: out, queue, register };
    },
  });
  const rows = data?.rows ?? [];
  const queue = data?.queue ?? [];

  const renewable = queue.filter((q) => q.risk === "low" && q.lastAssessment && q.lastAssessment.approved_at);

  const renew = useMutation({
    mutationFn: async (items: QueueItem[]) => {
      const today = new Date().toISOString().slice(0, 10);
      for (const q of items) {
        const next = nextReviewDate(new Date(), "low", reviewYears);
        const last = q.lastAssessment;
        const { error } = await supabase.from("aml_assessments").insert({
          client_id: q.clientId, created_by: q.ownerId, assessment_date: today, answers: last.answers, score: last.score,
          overall_risk: "low", next_review_date: next, renewed: true, assessor_notes: "Reconduction sans changement",
          approved_by: user!.id, approved_at: new Date().toISOString(),
        });
        if (error) throw error;
        await supabase.from("client_compliance").update({ next_review_date: next }).eq("client_id", q.clientId);
      }
      return items.length;
    },
    onSuccess: (n) => { setSelected(new Set()); qc.invalidateQueries({ queryKey: ["compliance_overview"] }); toast({ title: `${n} dossier(s) reconduit(s)` }); },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const approve = useMutation({
    mutationFn: async (assessmentId: string) => {
      const { error } = await supabase.from("aml_assessments").update({ approved_by: user!.id, approved_at: new Date().toISOString() }).eq("id", assessmentId);
      if (error) throw error;
    },
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["compliance_overview"] }); toast({ title: "Évaluation validée" }); },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const filtered = useMemo(() => {
    return rows.filter((r) => {
      if (filterStatus !== "all" && r.status !== filterStatus) return false;
      if (filterType !== "all" && r.type !== filterType) return false;
      if (search && !`${r.clientName} ${r.label}`.toLowerCase().includes(search.toLowerCase())) return false;
      return true;
    });
  }, [rows, search, filterStatus, filterType]);

  const stats = useMemo(() => ({
    overdue: rows.filter((r) => r.status === "overdue").length,
    dueSoon: rows.filter((r) => r.status === "due_soon").length,
    pending: rows.filter((r) => r.status === "pending").length,
    total: rows.length,
  }), [rows]);

  const handleGenerate = async () => {
    try {
      const res = await generateReminders.mutateAsync();
      toast({ title: "Rappels générés", description: `${res.created} créé(s), ${res.skipped} déjà existant(s).` });
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Shield className="h-7 w-7" /> Conformité
          </h1>
          <p className="text-muted-foreground">Suivi AML / GDPR / KYC global avec échéances et statut</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <Popover>
            <PopoverTrigger asChild><Button variant="outline"><Settings2 className="h-4 w-4 mr-2" />Délais de revue</Button></PopoverTrigger>
            <PopoverContent className="w-64 space-y-2">
              {(["high", "medium", "low"] as RiskLevel[]).map((l) => (
                <div key={l} className="flex items-center justify-between gap-2">
                  <Label htmlFor={`ry-${l}`}>Risque {RISK_LABEL[l]} (années)</Label>
                  <Input id={`ry-${l}`} type="number" min={1} max={10} className="w-20" value={reviewYears[l]}
                    onChange={(e) => setReviewYears({ ...reviewYears, [l]: Math.max(1, Number(e.target.value) || 1) })} />
                </div>
              ))}
            </PopoverContent>
          </Popover>
          <Button variant="outline" onClick={() => exportRegisterPdf(data?.register ?? [])} disabled={!data?.register.length}>
            <FileDown className="h-4 w-4 mr-2" />Registre PDF
          </Button>
          <Button variant="outline" onClick={() => exportRegisterCsv(data?.register ?? [])} disabled={!data?.register.length}>
            <FileDown className="h-4 w-4 mr-2" />CSV
          </Button>
          <Button onClick={handleGenerate} disabled={generateReminders.isPending}>
            <Bell className="h-4 w-4 mr-2" />
            Générer rappels d'échéances
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Total</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{stats.total}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-destructive">En retard</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-destructive">{stats.overdue}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">À venir (30j)</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{stats.dueSoon}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">À évaluer (AML)</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{queue.length}</p></CardContent></Card>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <CardTitle className="flex items-center gap-2"><ClipboardCheck className="h-5 w-5" />À évaluer ({queue.length})</CardTitle>
            {renewable.length > 0 && (
              <Button variant="outline" size="sm" disabled={selected.size === 0 || renew.isPending}
                onClick={() => renew.mutate(renewable.filter((q) => selected.has(q.clientId)))}>
                <RefreshCw className="h-4 w-4 mr-2" />Reconduire la sélection ({selected.size})
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? <p className="text-muted-foreground">Chargement...</p> : queue.length === 0 ? (
            <p className="text-muted-foreground text-center py-6">Tous les dossiers sont à jour.</p>
          ) : (
            <Table>
              <TableHeader><TableRow>
                <TableHead className="w-8"></TableHead><TableHead>Client</TableHead><TableHead>Responsable</TableHead>
                <TableHead>Risque actuel</TableHead><TableHead>Raisons</TableHead><TableHead></TableHead>
              </TableRow></TableHeader>
              <TableBody>
                {queue.map((q) => {
                  const canRenew = renewable.includes(q);
                  const pending = q.lastAssessment && !q.lastAssessment.approved_at;
                  return (
                    <TableRow key={q.clientId}>
                      <TableCell>
                        {canRenew && <Checkbox aria-label={`Sélectionner ${q.clientName}`} checked={selected.has(q.clientId)}
                          onCheckedChange={(v) => setSelected((s) => { const n = new Set(s); if (v) n.add(q.clientId); else n.delete(q.clientId); return n; })} />}
                      </TableCell>
                      <TableCell className="font-medium"><Link to={`/clients/${q.clientId}`} className="hover:underline">{q.clientName}</Link></TableCell>
                      <TableCell>{q.owner}</TableCell>
                      <TableCell>{q.risk ? <Badge variant={q.risk === "high" ? "destructive" : "outline"}>{RISK_LABEL[q.risk]}</Badge> : "—"}</TableCell>
                      <TableCell><div className="flex flex-wrap gap-1">{q.reasons.map((r) => <Badge key={r} variant="secondary">{r}</Badge>)}</div></TableCell>
                      <TableCell className="text-right space-x-2 whitespace-nowrap">
                        {pending && canApprove && (
                          <Button size="sm" variant="outline" onClick={() => approve.mutate(q.lastAssessment.id)} disabled={approve.isPending}>Valider</Button>
                        )}
                        <Button size="sm" onClick={() => setAssessing(q)}>Évaluer</Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <AmlAssessmentDialog open={!!assessing} onOpenChange={(o) => !o && setAssessing(null)}
        client={assessing ? { id: assessing.clientId, name: assessing.clientName, ownerId: assessing.ownerId } : null}
        prefill={assessing?.prefill ?? {}} reviewYears={reviewYears} canApprove={canApprove} />

      <Card>
        <CardHeader>
          <div className="flex flex-wrap gap-3 items-center justify-between">
            <CardTitle>Échéances de conformité</CardTitle>
            <div className="flex gap-2 flex-wrap">
              <Input placeholder="Rechercher..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
              <Select value={filterType} onValueChange={setFilterType}>
                <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les types</SelectItem>
                  <SelectItem value="KYC">KYC</SelectItem>
                  <SelectItem value="AML Review">Réévaluation AML</SelectItem>
                  <SelectItem value="Data Retention">Rétention GDPR</SelectItem>
                  <SelectItem value="GDPR Request">Demande GDPR</SelectItem>
                </SelectContent>
              </Select>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tous les statuts</SelectItem>
                  <SelectItem value="overdue">En retard</SelectItem>
                  <SelectItem value="due_soon">À venir</SelectItem>
                  <SelectItem value="ok">OK</SelectItem>
                  <SelectItem value="pending">En cours</SelectItem>
                  <SelectItem value="completed">Terminée</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <p className="text-muted-foreground">Chargement...</p>
          ) : filtered.length === 0 ? (
            <p className="text-muted-foreground text-center py-8">Aucune échéance de conformité.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Client</TableHead>
                  <TableHead>Responsable</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Objet</TableHead>
                  <TableHead>Échéance</TableHead>
                  <TableHead>Statut</TableHead>
                  <TableHead></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => {
                  const b = STATUS_BADGE[r.status];
                  const Icon = b.icon;
                  const d = daysUntil(r.dueDate);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.clientName}</TableCell>
                      <TableCell>{r.owner}</TableCell>
                      <TableCell><Badge variant="outline">{r.type}</Badge></TableCell>
                      <TableCell>
                        <div>{r.label}</div>
                        {r.meta && <div className="text-xs text-muted-foreground">{r.meta}</div>}
                      </TableCell>
                      <TableCell>
                        {r.dueDate ? (
                          <div>
                            <div>{new Date(r.dueDate).toLocaleDateString("fr-BE")}</div>
                            {d !== null && (
                              <div className="text-xs text-muted-foreground">
                                {d < 0 ? `${Math.abs(d)}j de retard` : `dans ${d}j`}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={b.variant} className="gap-1"><Icon className="h-3 w-3" />{b.label}</Badge>
                      </TableCell>
                      <TableCell>
                        <Button asChild variant="ghost" size="sm">
                          <Link to={`/clients/${r.clientId}`}><ExternalLink className="h-4 w-4" /></Link>
                        </Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
