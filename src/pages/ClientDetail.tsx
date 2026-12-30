import { STATUS_META, normalizeStatus } from "@/lib/deadlineStatus";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import VatSubmissionsCard from "@/components/VatSubmissionsCard";
import ClientEntityLinks from "@/components/ClientEntityLinks";
import { ClientPaymentsSection } from "@/components/ClientPaymentsSection";
import { DueAdvanceAlert } from "@/components/DueAdvanceAlert";
import { useInvoices } from "@/hooks/useInvoices";
import { useClientPayments } from "@/hooks/useClientPayments";
import { useCreditNotes } from "@/hooks/useCreditNotes";
import {
  useClient,
  useLinkedClient,
  useClientMandates,
  useClientMandatesMultiple,
  useClientCompliance,
  useClientNotes,
  useClientNotesMultiple,
  useAddNote,
  useAddMandate,
  useUpsertCompliance,
  useUpdateClient,
} from "@/hooks/useClients";
import { useDeadlines } from "@/hooks/useDeadlines";
import { useGenerateBelgianDeadlines } from "@/hooks/useBelgianDeadlines";
import { useClientCorrespondence } from "@/hooks/useEmailTemplates";
import CorrespondenceList from "@/components/CorrespondenceList";
import EmailComposer from "@/components/EmailComposer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ClientFlatFees } from "@/components/ClientFlatFees";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, Building2, Mail, Phone, MapPin, Send, User, CalendarPlus, Cake, Hash, FileText, Globe, Pencil, AlertTriangle, CalendarClock, Radio, Loader2 } from "lucide-react";
import ClientEditDialog from "@/components/ClientEditDialog";
import FiscalPortalsCard from "@/components/FiscalPortalsCard";
import BceLookupButton from "@/components/BceLookupButton";
import { useState, useMemo } from "react";
import { Constants } from "@/integrations/supabase/types";
import ComplianceTab from "@/components/ComplianceTab";
import ContactPersonsTab from "@/components/ContactPersonsTab";
import DocumentsTab from "@/components/DocumentsTab";
import DocumentRequests from "@/components/DocumentRequests";
import { updateFor, useUpdateDraft } from "@/hooks/useClientUpdates";
import { useDocumentRequests } from "@/hooks/useDocumentRequests";
import PeppolStatusBadge from "@/components/PeppolStatusBadge";
import PeppolHistoryCard from "@/components/PeppolHistoryCard";
import { usePeppolLookup } from "@/hooks/usePeppolLookup";
import type { Database } from "@/integrations/supabase/types";

type MandateType = Database["public"]["Enums"]["mandate_type"];
type MandateStatus = Database["public"]["Enums"]["mandate_status"];

const VAT_FREQUENCY_LABELS: Record<string, string> = { monthly: "mensuelle", quarterly: "trimestrielle", none: "aucune" };

const mandateTypeLabels: Record<MandateType, string> = {
  vat_returns: "VAT Returns",
  income_tax: "Income Tax",
  corporate_tax: "Corporate Tax",
  annual_accounts: "Annual Accounts",
  payroll: "Payroll",
  bookkeeping: "Bookkeeping",
  advisory: "Advisory",
  other: "Other",
};

export default function ClientDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") || "overview";
  const { toast } = useToast();
  const peppolLookup = usePeppolLookup();
  const { data: client, isLoading } = useClient(id);
  const linkedClientId = (client as any)?.linked_client_id;
  const { data: linkedClient } = useLinkedClient(linkedClientId);

  // Collect both client IDs for combined queries
  const allClientIds = useMemo(() => {
    const ids: string[] = [];
    if (id) ids.push(id);
    if (linkedClientId) ids.push(linkedClientId);
    return ids;
  }, [id, linkedClientId]);

  const { data: mandates = [] } = useClientMandatesMultiple(allClientIds);
  const { data: compliance } = useClientCompliance(id);
  const { data: linkedCompliance } = useClientCompliance(linkedClientId);
  const { data: notes = [] } = useClientNotesMultiple(allClientIds);
  const { data: allDeadlines = [] } = useDeadlines();
  const addNote = useAddNote();
  const addMandate = useAddMandate();
  const upsertCompliance = useUpsertCompliance();
  const updateClient = useUpdateClient();
  const generateBelgianDeadlines = useGenerateBelgianDeadlines();
  const { data: correspondence = [] } = useClientCorrespondence(id);
  const { data: allInvoices = [] } = useInvoices();
  const { data: clientPayments = [] } = useClientPayments(id);
  const { data: creditNotes = [] } = useCreditNotes();

  const [noteText, setNoteText] = useState("");
  const [noteTarget, setNoteTarget] = useState<string>("primary");
  const [mandateTarget, setMandateTarget] = useState<string>("primary");
  const [emailComposerOpen, setEmailComposerOpen] = useState(false);
  const { data: documentRequests = [] } = useDocumentRequests({ clientId: id });
  const updateDraft = useUpdateDraft();
  const [newMandate, setNewMandate] = useState<{ mandate_type: MandateType; status: MandateStatus }>({
    mandate_type: "vat_returns",
    status: "active",
  });
  const [editOpen, setEditOpen] = useState(false);

  const clientType = (client as any)?.client_type || "business";
  const isBusiness = clientType === "business";

  // Deadlines for both entities
  const clientDeadlines = useMemo(() => 
    allDeadlines.filter((d: any) => allClientIds.includes(d.client_id)),
    [allDeadlines, allClientIds]
  );

  // AGO deadline indicator
  const agoDeadline = useMemo(() => {
    if (!client || !isBusiness || !(client as any).ago_month) return null;
    const ago = clientDeadlines.find(
      (d: any) => d.title?.toLowerCase().includes("assemblée générale") && d.status !== "completed" && d.status !== "filed"
    );
    if (!ago) return null;
    const dueDate = new Date((ago as any).due_date);
    const now = new Date();
    const diffDays = Math.ceil((dueDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
    return { ...ago, diffDays, isOverdue: diffDays < 0, isClose: diffDays >= 0 && diffDays <= 30 };
  }, [clientDeadlines, isBusiness, client]);

  if (isLoading) {
    return <div className="flex items-center justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
  }

  if (!client) {
    return <div className="py-12 text-center text-muted-foreground">Client not found</div>;
  }

  const getEntityLabel = (entityClientId: string) => {
    if (entityClientId === id) return isBusiness ? "Business" : "Person";
    if (entityClientId === linkedClientId) return linkedClient ? ((linkedClient as any).client_type === "business" ? "Business" : "Person") : "Linked";
    return "";
  };

  const getTargetClientId = (target: string) => target === "linked" && linkedClientId ? linkedClientId : id!;

  const handleAddNote = async () => {
    if (!noteText.trim()) return;
    try {
      await addNote.mutateAsync({ clientId: getTargetClientId(noteTarget), content: noteText.trim() });
      setNoteText("");
      toast({ title: "Note added" });
    } catch {
      toast({ title: "Error adding note", variant: "destructive" });
    }
  };

  const handleAddMandate = async () => {
    try {
      await addMandate.mutateAsync({ client_id: getTargetClientId(mandateTarget), ...newMandate });
      toast({ title: "Mandate added" });
    } catch {
      toast({ title: "Error adding mandate", variant: "destructive" });
    }
  };

  const handleComplianceUpdate = async (targetClientId: string, currentCompliance: any, field: string, value: any) => {
    try {
      await upsertCompliance.mutateAsync({
        client_id: targetClientId,
        aml_risk: currentCompliance?.aml_risk ?? "low",
        kyc_status: currentCompliance?.kyc_status ?? "not_started",
        gdpr_consent: currentCompliance?.gdpr_consent ?? false,
        ...{ [field]: value },
      });
      toast({ title: "Compliance updated" });
    } catch {
      toast({ title: "Error updating compliance", variant: "destructive" });
    }
  };

  const EntityBadge = ({ clientId }: { clientId: string }) => (
    <Badge variant="outline" className="text-xs shrink-0">
      {clientId === id
        ? (isBusiness ? <Building2 className="h-3 w-3 mr-1" /> : <User className="h-3 w-3 mr-1" />)
        : (linkedClient && (linkedClient as any).client_type === "business" ? <Building2 className="h-3 w-3 mr-1" /> : <User className="h-3 w-3 mr-1" />)}
      {getEntityLabel(clientId)}
    </Badge>
  );

  return (
    <div className="space-y-6 max-w-4xl">
      <Button variant="ghost" className="gap-2" onClick={() => navigate("/clients")}>
        <ArrowLeft className="h-4 w-4" /> Back to clients
      </Button>

      <div className="flex items-start justify-between">
        <div>
          <div className="flex items-center gap-2">
            {isBusiness ? <Building2 className="h-5 w-5 text-muted-foreground" /> : <User className="h-5 w-5 text-muted-foreground" />}
            <h1 className="text-2xl font-semibold tracking-tight">{client.company_name}</h1>
          </div>
          {linkedClient && (
            <p className="text-sm text-muted-foreground mt-1 flex items-center gap-1">
              {(linkedClient as any).client_type === "business" ? <Building2 className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
              Linked: {linkedClient.company_name}
            </p>
          )}
          <div className="flex items-center gap-2 mt-1.5 flex-wrap">
            {client.vat_number && (
              <Badge variant="outline" className="text-xs font-mono">{client.vat_number}</Badge>
            )}
            {(client as any).company_number && (
              <Badge variant="outline" className="text-xs font-mono">KBO: {(client as any).company_number}</Badge>
            )}
            <Badge variant="outline" className="text-xs">
              TVA : {VAT_FREQUENCY_LABELS[client.vat_frequency ?? ""] ?? "à compléter"}
            </Badge>
            {(client as any).legal_form && (
              <Badge variant="outline" className="text-xs">{(client as any).legal_form}</Badge>
            )}
            {(client as any).tax_regime && (
              <Badge variant="outline" className="text-xs">{(client as any).tax_regime}</Badge>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-1.5" onClick={() => setEditOpen(true)}>
            <Pencil className="h-3.5 w-3.5" /> Modifier
          </Button>
          <Badge variant={client.status === "active" ? "default" : "secondary"}>{client.status}</Badge>
        </div>
      </div>

      <ClientEditDialog client={client} open={editOpen} onOpenChange={setEditOpen} />

      {activeTab !== "payments" && (
        <DueAdvanceAlert
          invoices={allInvoices as any[]}
          payments={clientPayments}
          creditNotes={creditNotes as any[]}
          clients={[client]}
          clientId={client.id}
          onAction={() => setSearchParams((prev) => { const n = new URLSearchParams(prev); n.set("tab", "payments"); return n; })}
        />
      )}

      <Tabs
        value={activeTab}
        onValueChange={(value) => setSearchParams((prev) => {
          const next = new URLSearchParams(prev);
          if (value === "overview") next.delete("tab");
          else next.set("tab", value);
          return next;
        })}
      >
        <TabsList className="max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="payments">Paiements</TabsTrigger>
          <TabsTrigger value="deadlines">Deadlines ({clientDeadlines.length})</TabsTrigger>
          <TabsTrigger value="mandates">Mandates ({mandates.length})</TabsTrigger>
          <TabsTrigger value="contacts">Contacts</TabsTrigger>
          <TabsTrigger value="documents">Documents</TabsTrigger>
          <TabsTrigger value="compliance">Compliance</TabsTrigger>
          <TabsTrigger value="emails">E-mails ({correspondence.length})</TabsTrigger>
          <TabsTrigger value="notes">Notes ({notes.length})</TabsTrigger>
          <TabsTrigger value="billing">Forfaits</TabsTrigger>
          <TabsTrigger value="vat">TVA</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4 mt-4">
          <ClientEntityLinks key={`${client.id}-${client.linked_client_id}-${client.billing_client_id}`} client={client} />
          {/* AGO Deadline Indicator */}
          {agoDeadline && (agoDeadline.isOverdue || agoDeadline.isClose) && (
            <div className={`flex items-center gap-3 rounded-lg border px-4 py-3 ${
              agoDeadline.isOverdue
                ? "border-destructive/50 bg-destructive/10 text-destructive"
                : "border-yellow-500/50 bg-yellow-500/10 text-yellow-700 dark:text-yellow-400"
            }`}>
              {agoDeadline.isOverdue ? (
                <AlertTriangle className="h-5 w-5 shrink-0" />
              ) : (
                <CalendarClock className="h-5 w-5 shrink-0" />
              )}
              <div className="flex-1">
                <p className="text-sm font-medium">
                  {agoDeadline.isOverdue
                    ? `AGO en retard de ${Math.abs(agoDeadline.diffDays)} jour${Math.abs(agoDeadline.diffDays) > 1 ? "s" : ""}`
                    : `AGO dans ${agoDeadline.diffDays} jour${agoDeadline.diffDays > 1 ? "s" : ""}`}
                </p>
                <p className="text-xs opacity-80">
                  Échéance : {new Date((agoDeadline as any).due_date).toLocaleDateString("fr-BE", { day: "numeric", month: "long", year: "numeric" })}
                </p>
              </div>
              <Button variant="outline" size="sm" onClick={() => {
                const tabEl = document.querySelector('[data-value="deadlines"]') as HTMLButtonElement;
                tabEl?.click();
              }}>
                Voir deadline
              </Button>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-2">
            {/* Contact Information */}
            <Card>
              <CardHeader><CardTitle className="text-base">Contact Information</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2 text-sm">
                  <Building2 className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">Contact:</span>
                  <span>{client.contact_person || "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Mail className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span>{client.email || "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Phone className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span>{client.phone || "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <MapPin className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span>{[client.address, client.postal_code, client.city, client.country].filter(Boolean).join(", ") || "—"}</span>
                </div>
                {(client as any).date_of_birth && (
                  <div className="flex items-center gap-2 text-sm">
                    <Cake className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span>{new Date((client as any).date_of_birth).toLocaleDateString()}</span>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Tax & Fiscal */}
            <Card>
              <CardHeader><CardTitle className="text-base">Tax & Fiscal</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex items-center gap-2 text-sm">
                  <Hash className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">VAT:</span>
                  <span className="font-mono">{client.vat_number || "—"}</span>
                </div>
                {isBusiness && (
                  <div className="flex items-center gap-2 text-sm">
                    <Hash className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-muted-foreground">KBO:</span>
                    <span className="font-mono">{(client as any).company_number || "—"}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">NACE:</span>
                  <span>{(client as any).nace_codes?.length ? (client as any).nace_codes.join(", ") : "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">Regime:</span>
                  <span>{(client as any).tax_regime || "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Globe className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">Intervat:</span>
                  <span>{(client as any).intervat_access || "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Globe className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">MyMinfin:</span>
                  <span>{(client as any).myminfin_access || "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <FileText className="h-4 w-4 text-muted-foreground shrink-0" />
                  <span className="text-muted-foreground">Délai paiement:</span>
                  <span>{(client as any).payment_delay_days ?? 30} jours</span>
                </div>
                {(client as any).start_date && (
                  <div className="flex items-center gap-2 text-sm">
                    <CalendarPlus className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-muted-foreground">Début:</span>
                    <span>{new Date((client as any).start_date).toLocaleDateString("fr-BE")}</span>
                  </div>
                )}
                {clientType === "business" && (client as any).ago_month && (
                  <div className="flex items-center gap-2 text-sm">
                    <CalendarPlus className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-muted-foreground">AGO:</span>
                    <span className="capitalize">{(client as any).ago_month}</span>
                  </div>
                )}
                <div className="pt-2 border-t border-border/50 space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Radio className="h-4 w-4 text-muted-foreground shrink-0" />
                    <span className="text-muted-foreground">PEPPOL:</span>
                    <PeppolStatusBadge
                      capable={(client as any).peppol_capable}
                      participantId={(client as any).peppol_participant_id}
                      documentTypes={(client as any).peppol_document_types}
                      lookupAt={(client as any).peppol_lookup_at}
                      error={(client as any).peppol_lookup_error}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      className="ml-auto h-7 gap-1.5 text-xs"
                      disabled={peppolLookup.isPending}
                      onClick={() => peppolLookup.mutate(client.id)}
                    >
                      {peppolLookup.isPending ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <Radio className="h-3 w-3" />
                      )}
                      {(client as any).peppol_lookup_at ? "Re-vérifier" : "Check PEPPOL"}
                    </Button>
                  </div>
                  {(client as any).peppol_capable && (client as any).peppol_participant_id && (
                    <div className="text-xs text-muted-foreground font-mono pl-6 break-all">
                      {(client as any).peppol_participant_id}
                    </div>
                  )}
                  {(client as any).peppol_capable && Array.isArray((client as any).peppol_document_types) && (client as any).peppol_document_types.length > 0 && (
                    <div className="pl-6 space-y-1">
                      <div className="text-xs text-muted-foreground">Documents acceptés :</div>
                      <div className="flex flex-wrap gap-1.5">
                        {(client as any).peppol_document_types.map((t: string) => {
                          const s = t.toLowerCase();
                          let label = t.split("##")[0].split("::").pop() || t;
                          if (s.includes("invoice-2") && s.includes("billing:3")) label = "BIS 3.0 Invoice";
                          else if (s.includes("creditnote-2") && s.includes("billing:3")) label = "BIS 3.0 Credit Note";
                          else if (s.includes("order-2")) label = "Order";
                          else if (s.includes("despatchadvice-2")) label = "Despatch Advice";
                          else if (s.includes("catalogue-2")) label = "Catalogue";
                          else if (s.includes("orderresponse-2")) label = "Order Response";
                          else if (s.includes("applicationresponse-2")) label = "Application Response";
                          return (
                            <span key={t} className="inline-flex items-center rounded-md bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 px-2 py-0.5 text-xs font-medium border border-emerald-500/20">
                              {label}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  {(client as any).peppol_capable === false && (client as any).peppol_lookup_error && (
                    <div className="pl-6 text-xs text-destructive">{(client as any).peppol_lookup_error}</div>
                  )}
                </div>
              </CardContent>
            </Card>
          </div>

          <PeppolHistoryCard clientId={client.id} />

          {linkedClient && (
            <Card>
              <CardHeader><CardTitle className="text-base">Linked {(linkedClient as any).client_type === "business" ? "Business" : "Person"}: {linkedClient.company_name}</CardTitle></CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-3">
                <div className="flex items-center gap-2 text-sm">
                  <Mail className="h-4 w-4 text-muted-foreground" />
                  <span>{linkedClient.email || "—"}</span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Phone className="h-4 w-4 text-muted-foreground" />
                  <span>{linkedClient.phone || "—"}</span>
                </div>
                {(linkedClient as any).vat_number && (
                  <div className="flex items-center gap-2 text-sm">
                    <Hash className="h-4 w-4 text-muted-foreground" />
                    <span className="font-mono">{(linkedClient as any).vat_number}</span>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* BCE Lookup */}
          <BceLookupButton
            initialNumber={(client as any).company_number || ""}
            onExtracted={async (data) => {
              try {
              const { legal_form: rawLf, ...updateData } = data;
              const updatePayload: Record<string, any> = { ...updateData };
              if (rawLf) {
                const normMap: Record<string, string> = {
                  "société à responsabilité limitée": "SRL", "société anonyme": "SA",
                  "société coopérative": "SC", "société en nom collectif": "SNC",
                  "société en commandite simple": "SCS", "société en commandite par actions": "SCA",
                  "association sans but lucratif": "ASBL", "association internationale sans but lucratif": "AISBL",
                  "fondation": "Fondation", "entreprise individuelle": "Entreprise individuelle",
                  "société simple": "Société simple", "groupement d'intérêt économique": "GIE",
                  "société européenne": "SE",
                };
                const lower = rawLf.toLowerCase().trim();
                const matched = Object.entries(normMap).find(([k]) => lower.includes(k));
                updatePayload.legal_form = matched ? matched[1] : rawLf.trim();
              }
              await updateClient.mutateAsync({ id: client.id, ...updatePayload });
                toast({ title: "Données BCE importées", description: "La fiche client a été mise à jour." });
              } catch (err: any) {
                toast({ title: "Erreur", description: err.message, variant: "destructive" });
              }
            }}
          />

          {/* Fiscal Portals */}
          <FiscalPortalsCard
            clientType={clientType}
            intervatAccess={(client as any).intervat_access}
            myminfinAccess={(client as any).myminfin_access}
          />

          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Mandates</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold">{mandates.length}</p></CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">AML Risk</CardTitle></CardHeader>
              <CardContent>
                <Badge variant={compliance?.aml_risk === "high" ? "destructive" : compliance?.aml_risk === "medium" ? "secondary" : "default"}>
                  {compliance?.aml_risk || "Not assessed"}
                </Badge>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">Deadlines</CardTitle></CardHeader>
              <CardContent><p className="text-2xl font-bold">{clientDeadlines.length}</p></CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="deadlines" className="space-y-4 mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Generate Belgian Deadlines</CardTitle></CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-3">
                Crée les échéances belges d'une année : déclarations TVA ({VAT_FREQUENCY_LABELS[client.vat_frequency ?? ""] ?? "périodicité à compléter"}) et {isBusiness ? "impôt des sociétés (ISOC) avec versements anticipés" : "impôt des personnes physiques (IPP)"}.
              </p>
              <div className="flex items-end gap-3">
                <div className="space-y-2">
                  <Label>Périodicité TVA</Label>
                  <Select
                    value={client.vat_frequency ?? ""}
                    onValueChange={async (v) => {
                      if (!v) return;
                      await updateClient.mutateAsync({ id: id!, vat_frequency: v });
                      toast({ title: "Périodicité TVA enregistrée" });
                    }}
                  >
                    <SelectTrigger className="w-36" aria-label="Périodicité TVA"><SelectValue placeholder="À compléter" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="monthly">Mensuelle</SelectItem>
                      <SelectItem value="quarterly">Trimestrielle</SelectItem>
                      <SelectItem value="none">Aucune</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Year</Label>
                  <Select defaultValue={String(new Date().getFullYear())} onValueChange={() => {}}>
                    <SelectTrigger className="w-24" id="deadline-year"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {[new Date().getFullYear(), new Date().getFullYear() + 1].map((y) => (
                        <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button
                  className="gap-2"
                  disabled={generateBelgianDeadlines.isPending || !client.vat_frequency}
                  onClick={async () => {
                    const yearEl = document.getElementById("deadline-year") as HTMLButtonElement;
                    const year = parseInt(yearEl?.textContent || String(new Date().getFullYear()));
                    try {
                      const result = await generateBelgianDeadlines.mutateAsync({
                        clientId: id!,
                        clientType: clientType as "business" | "physical_person",
                        vatFrequency: client.vat_frequency as "monthly" | "quarterly" | "none",
                        year,
                      });
                      toast({
                        title: "Deadlines generated",
                        description: `${result.inserted} created, ${result.skipped} skipped (already exist).`,
                      });
                    } catch (err: any) {
                      toast({ title: "Error", description: err.message, variant: "destructive" });
                    }
                  }}
                >
                  <CalendarPlus className="h-4 w-4" />
                  {generateBelgianDeadlines.isPending ? "Generating…" : "Generate deadlines"}
                </Button>
              </div>
            </CardContent>
          </Card>

          {clientDeadlines.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No deadlines for this client</p>
          ) : (
            <div className="space-y-2">
              {clientDeadlines.map((d: any) => {
                const statusLabel: Record<string, string> = {
                  pending: "Pending", in_progress: "In Progress", documents_requested: "Docs Requested",
                  documents_received: "Docs Received", prepared: "Prepared", under_review: "Under Review",
                  filed: "Filed", completed: "Completed", overdue: "Overdue",
                };
                return (
                  <Card key={d.id}>
                    <CardContent className="flex items-center justify-between p-4">
                      <div className="flex items-center gap-3">
                        <EntityBadge clientId={d.client_id} />
                        <div>
                          <p className="font-medium">{d.title}</p>
                          <div className="flex items-center gap-2 text-sm text-muted-foreground">
                            <span>Due: {new Date(d.due_date + "T00:00:00").toLocaleDateString()}</span>
                            {d.filing_reference && <span>• Ref: {d.filing_reference}</span>}
                          </div>
                        </div>
                      </div>
                      <span className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STATUS_META[normalizeStatus(d.status)].className}`}>
                        {STATUS_META[normalizeStatus(d.status)].label}
                      </span>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        <TabsContent value="mandates" className="space-y-4 mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Add Mandate</CardTitle></CardHeader>
            <CardContent>
              <div className="flex gap-3 items-end flex-wrap">
                {linkedClient && (
                  <div className="space-y-2">
                    <Label>For</Label>
                    <Select value={mandateTarget} onValueChange={setMandateTarget}>
                      <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="primary">{client.company_name}</SelectItem>
                        <SelectItem value="linked">{linkedClient.company_name}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}
                <div className="space-y-2 flex-1">
                  <Label>Service type</Label>
                  <Select value={newMandate.mandate_type} onValueChange={(v) => setNewMandate((p) => ({ ...p, mandate_type: v as MandateType }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Constants.public.Enums.mandate_type.map((t) => (
                        <SelectItem key={t} value={t}>{mandateTypeLabels[t]}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>Status</Label>
                  <Select value={newMandate.status} onValueChange={(v) => setNewMandate((p) => ({ ...p, status: v as MandateStatus }))}>
                    <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Constants.public.Enums.mandate_status.map((s) => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={handleAddMandate} disabled={addMandate.isPending} className="gap-2">
                  <Plus className="h-4 w-4" /> Add
                </Button>
              </div>
            </CardContent>
          </Card>

          {mandates.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No mandates yet</p>
          ) : (
            <div className="space-y-2">
              {mandates.map((m: any) => (
                <Card key={m.id}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div className="flex items-center gap-3">
                      {linkedClient && <EntityBadge clientId={m.client_id} />}
                      <div>
                        <p className="font-medium">{mandateTypeLabels[m.mandate_type as MandateType]}</p>
                        <p className="text-sm text-muted-foreground">
                          Since {new Date(m.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>
                    <Badge variant={m.status === "active" ? "default" : "secondary"}>{m.status}</Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="compliance" className="space-y-4 mt-4">
          <ComplianceTab clientId={id!} clientName={client.company_name} compliance={compliance} />
          {linkedClient && linkedClientId && (
            <>
              <div className="border-t pt-4">
                <h3 className="text-sm font-medium text-muted-foreground mb-4">Linked: {linkedClient.company_name}</h3>
                <ComplianceTab clientId={linkedClientId} clientName={linkedClient.company_name} compliance={linkedCompliance} />
              </div>
            </>
          )}
        </TabsContent>

        <TabsContent value="emails" className="space-y-4 mt-4">
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setEmailComposerOpen(true)} className="gap-2">
              <Mail className="h-4 w-4" /> Écrire un e-mail
            </Button>
            <Button variant="outline" disabled={updateDraft.preparing} onClick={() => {
              const update = updateFor(client, allDeadlines.filter((d) => d.client_id === client.id), documentRequests, false);
              if (update.empty) toast({ title: "Rien à signaler", description: update.late.length ? `En retard : ${update.late.join(", ")}` : "Aucune échéance terminée, en cours ou à venir ces 30 prochains jours." });
              else updateDraft.prepare(client, update, documentRequests);
            }}>Faire le point avec le client</Button>
          </div>

          <CorrespondenceList mails={correspondence} />

          <EmailComposer
            open={emailComposerOpen}
            onOpenChange={setEmailComposerOpen}
            client={client}
          />
          <EmailComposer open={!!updateDraft.draft} onOpenChange={(open) => !open && updateDraft.close()} client={client} prepared={updateDraft.draft?.mail} />
        </TabsContent>

        <TabsContent value="billing" className="space-y-4 mt-4">
          <ClientFlatFees clientId={client.id} />
        </TabsContent>

        <TabsContent value="payments" className="space-y-4 mt-4">
          <ClientPaymentsSection clients={[client]} invoices={allInvoices as any[]} clientId={client.id} />
        </TabsContent>

        <TabsContent value="vat" className="space-y-4 mt-4">
          <VatSubmissionsCard clientId={client.id} />
        </TabsContent>

        <TabsContent value="notes" className="space-y-4 mt-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex gap-2">
                {linkedClient && (
                  <Select value={noteTarget} onValueChange={setNoteTarget}>
                    <SelectTrigger className="w-40 shrink-0"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="primary">{client.company_name}</SelectItem>
                      <SelectItem value="linked">{linkedClient.company_name}</SelectItem>
                    </SelectContent>
                  </Select>
                )}
                <Textarea
                  placeholder="Add a note…"
                  value={noteText}
                  onChange={(e) => setNoteText(e.target.value)}
                  className="min-h-[80px]"
                />
                <Button onClick={handleAddNote} disabled={addNote.isPending || !noteText.trim()} size="icon" className="shrink-0 self-end">
                  <Send className="h-4 w-4" />
                </Button>
              </div>
            </CardContent>
          </Card>

          {notes.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">No notes yet</p>
          ) : (
            <div className="space-y-2">
              {notes.map((note: any) => (
                <Card key={note.id}>
                  <CardContent className="p-4">
                    <div className="flex items-center gap-2 mb-1">
                      {linkedClient && <EntityBadge clientId={note.client_id} />}
                    </div>
                    <p className="text-sm whitespace-pre-wrap">{note.content}</p>
                    <p className="mt-2 text-xs text-muted-foreground">
                      {new Date(note.created_at).toLocaleString()}
                    </p>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>
        <TabsContent value="contacts" className="mt-4">
          <ContactPersonsTab clientId={id!} />
        </TabsContent>

        <TabsContent value="documents" className="mt-4 space-y-6">
          <DocumentRequests client={client} />
          <DocumentsTab clientId={id!} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
