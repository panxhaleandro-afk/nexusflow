import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Shield, AlertTriangle, CheckCircle2, Clock, Bell, ExternalLink } from "lucide-react";
import { useGenerateComplianceReminders } from "@/hooks/useComplianceReminders";
import { useToast } from "@/hooks/use-toast";

type Row = {
  id: string;
  type: "KYC" | "AML Review" | "Data Retention" | "GDPR Request";
  clientId: string;
  clientName: string;
  label: string;
  dueDate: string | null;
  status: "ok" | "due_soon" | "overdue" | "pending" | "completed";
  meta?: string;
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

export default function Compliance() {
  const { user } = useAuth();
  const { toast } = useToast();
  const generateReminders = useGenerateComplianceReminders();
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [filterType, setFilterType] = useState<string>("all");

  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["compliance_overview", user?.id],
    enabled: !!user,
    queryFn: async (): Promise<Row[]> => {
      const [clientsRes, complianceRes, kycRes, gdprRes] = await Promise.all([
        supabase.from("clients").select("id, company_name").eq("created_by", user!.id),
        supabase.from("client_compliance").select("*").eq("created_by", user!.id),
        supabase.from("kyc_documents").select("*").eq("created_by", user!.id),
        supabase.from("gdpr_data_requests").select("*").eq("created_by", user!.id),
      ]);
      const clientMap = new Map((clientsRes.data || []).map((c) => [c.id, c.company_name]));
      const out: Row[] = [];

      for (const c of complianceRes.data || []) {
        const name = clientMap.get(c.client_id) || "—";
        if (c.next_review_date) {
          out.push({
            id: `aml-${c.id}`,
            type: "AML Review",
            clientId: c.client_id,
            clientName: name,
            label: `Réévaluation AML (risque ${c.aml_risk})`,
            dueDate: c.next_review_date,
            status: computeStatus(c.next_review_date),
            meta: `KYC: ${c.kyc_status}`,
          });
        }
        if (c.retention_expiry_date) {
          out.push({
            id: `ret-${c.id}`,
            type: "Data Retention",
            clientId: c.client_id,
            clientName: name,
            label: "Fin de rétention GDPR",
            dueDate: c.retention_expiry_date,
            status: computeStatus(c.retention_expiry_date),
          });
        }
      }

      for (const k of kycRes.data || []) {
        if (!k.expiry_date) continue;
        const name = clientMap.get(k.client_id) || "—";
        out.push({
          id: `kyc-${k.id}`,
          type: "KYC",
          clientId: k.client_id,
          clientName: name,
          label: `${k.document_type.replace(/_/g, " ")}${k.reference ? ` (${k.reference})` : ""}`,
          dueDate: k.expiry_date,
          status: computeStatus(k.expiry_date),
        });
      }

      for (const g of gdprRes.data || []) {
        const name = clientMap.get(g.client_id) || "—";
        out.push({
          id: `gdpr-${g.id}`,
          type: "GDPR Request",
          clientId: g.client_id,
          clientName: name,
          label: `Demande ${g.request_type}`,
          dueDate: g.completion_date,
          status: g.status === "completed" ? "completed" : "pending",
          meta: `Reçue le ${new Date(g.request_date).toLocaleDateString("fr-BE")}`,
        });
      }

      return out.sort((a, b) => {
        const da = a.dueDate ? new Date(a.dueDate).getTime() : Infinity;
        const db = b.dueDate ? new Date(b.dueDate).getTime() : Infinity;
        return da - db;
      });
    },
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
        <Button onClick={handleGenerate} disabled={generateReminders.isPending}>
          <Bell className="h-4 w-4 mr-2" />
          Générer rappels d'échéances
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Total</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{stats.total}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-destructive">En retard</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold text-destructive">{stats.overdue}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">À venir (30j)</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{stats.dueSoon}</p></CardContent></Card>
        <Card><CardHeader className="pb-2"><CardTitle className="text-sm font-medium text-muted-foreground">Demandes GDPR en cours</CardTitle></CardHeader><CardContent><p className="text-2xl font-bold">{stats.pending}</p></CardContent></Card>
      </div>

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
