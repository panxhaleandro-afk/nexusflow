import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import SavedDateInput from "@/components/SavedDateInput";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { useKycDocuments, useAddKycDocument, useDeleteKycDocument } from "@/hooks/useKycDocuments";
import { useUboRecords, useAddUboRecord, useDeleteUboRecord } from "@/hooks/useUboRecords";
import { useAmlAssessments, useAddAmlAssessment } from "@/hooks/useAmlAssessments";
import { useClientAcceptance, useUpsertClientAcceptance } from "@/hooks/useClientAcceptance";
import { useGdprRequests, useAddGdprRequest, useUpdateGdprRequest } from "@/hooks/useGdprRequests";
import { useUpsertCompliance } from "@/hooks/useClients";
import { useGenerateComplianceReminders } from "@/hooks/useComplianceReminders";
import { Plus, Trash2, Upload, AlertTriangle, Shield, FileText, Users, CheckCircle2, Bell, ExternalLink } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { KYC_TYPE_LABELS } from "@/lib/compliance/riskScore";

interface ComplianceTabProps {
  clientId: string;
  clientName: string;
  compliance: any;
}

export default function ComplianceTab({ clientId, clientName, compliance }: ComplianceTabProps) {
  const { toast } = useToast();
  const upsertCompliance = useUpsertCompliance();
  const generateReminders = useGenerateComplianceReminders();

  // Data hooks
  const { data: kycDocs = [] } = useKycDocuments(clientId);
  const { data: ubos = [] } = useUboRecords(clientId);
  const { data: assessments = [] } = useAmlAssessments(clientId);
  const { data: acceptance } = useClientAcceptance(clientId);
  const { data: gdprRequests = [] } = useGdprRequests(clientId);

  // Mutations
  const addKycDoc = useAddKycDocument();
  const deleteKycDoc = useDeleteKycDocument();
  const addUbo = useAddUboRecord();
  const deleteUbo = useDeleteUboRecord();
  const addAssessment = useAddAmlAssessment();
  const upsertAcceptance = useUpsertClientAcceptance();
  const addGdprRequest = useAddGdprRequest();
  const updateGdprRequest = useUpdateGdprRequest();

  // Local state for forms
  const [kycForm, setKycForm] = useState({ documentType: "passport", reference: "", expiryDate: "", notes: "" });
  const [kycFile, setKycFile] = useState<File | null>(null);
  const [uboForm, setUboForm] = useState({ fullName: "", nationality: "", ownershipPercentage: "", dateOfBirth: "" });
  const [amlForm, setAmlForm] = useState({ pepStatus: false, highRiskCountry: false, complexStructure: false, cashIntensive: false, sourceOfFunds: "", businessActivity: "", assessorNotes: "" });
  const [gdprForm, setGdprForm] = useState({ requestType: "access", notes: "" });
  const [acceptanceStatus, setAcceptanceStatus] = useState(acceptance?.status || "pending");
  const [acceptanceConditions, setAcceptanceConditions] = useState(acceptance?.conditions || "");

  const handleComplianceField = async (field: string, value: any) => {
    try {
      await upsertCompliance.mutateAsync({
        client_id: clientId,
        aml_risk: compliance?.aml_risk ?? "low",
        kyc_status: compliance?.kyc_status ?? "not_started",
        gdpr_consent: compliance?.gdpr_consent ?? false,
        ...{ [field]: value },
      });
      toast({ title: "Updated" });
      return true;
    } catch {
      toast({ title: "Error", variant: "destructive" });
      return false;
    }
  };

  const calculateRisk = () => {
    const factors = [amlForm.pepStatus, amlForm.highRiskCountry, amlForm.complexStructure, amlForm.cashIntensive].filter(Boolean).length;
    if (factors >= 3) return "high";
    if (factors >= 1) return "medium";
    return "low";
  };

  const handleAddAssessment = async () => {
    const overallRisk = calculateRisk();
    try {
      await addAssessment.mutateAsync({ clientId, ...amlForm, overallRisk });
      await handleComplianceField("aml_risk", overallRisk);
      setAmlForm({ pepStatus: false, highRiskCountry: false, complexStructure: false, cashIntensive: false, sourceOfFunds: "", businessActivity: "", assessorNotes: "" });
      toast({ title: "Risk assessment saved" });
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const handleAddKycDoc = async () => {
    if (!kycForm.documentType) return;
    try {
      await addKycDoc.mutateAsync({
        clientId,
        documentType: kycForm.documentType,
        reference: kycForm.reference,
        expiryDate: kycForm.expiryDate,
        notes: kycForm.notes,
        file: kycFile || undefined,
      });
      setKycForm({ documentType: "passport", reference: "", expiryDate: "", notes: "" });
      setKycFile(null);
      toast({ title: "Document added" });
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const handleAddUbo = async () => {
    if (!uboForm.fullName.trim()) return;
    try {
      await addUbo.mutateAsync({
        clientId,
        fullName: uboForm.fullName,
        nationality: uboForm.nationality,
        ownershipPercentage: uboForm.ownershipPercentage ? parseFloat(uboForm.ownershipPercentage) : undefined,
        dateOfBirth: uboForm.dateOfBirth,
      });
      setUboForm({ fullName: "", nationality: "", ownershipPercentage: "", dateOfBirth: "" });
      toast({ title: "UBO added" });
    } catch {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  const isExpired = (date: string | null) => {
    if (!date) return false;
    return new Date(date) < new Date();
  };

  return (
    <div className="space-y-6">
      {/* Generate Compliance Reminders */}
      <Card>
        <CardContent className="flex items-center justify-between p-4">
          <div>
            <p className="text-sm font-medium">Compliance Reminders</p>
            <p className="text-xs text-muted-foreground">
              Scan for expiring KYC documents, overdue AML reviews, and GDPR retention deadlines. Creates deadline entries automatically. Also runs daily at 7:00 AM.
            </p>
          </div>
          <Button
            variant="outline"
            className="gap-2 shrink-0"
            disabled={generateReminders.isPending}
            onClick={async () => {
              try {
                const result = await generateReminders.mutateAsync();
                toast({
                  title: "Compliance scan complete",
                  description: `${result.created} new reminder(s) created, ${result.skipped} already exist.`,
                });
              } catch {
                toast({ title: "Error scanning compliance", variant: "destructive" });
              }
            }}
          >
            <Bell className="h-4 w-4" />
            {generateReminders.isPending ? "Scanning…" : "Generate Reminders"}
          </Button>
        </CardContent>
      </Card>

      {/* Client Acceptance */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4" /> Client Acceptance
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-end gap-3 flex-wrap">
            <div className="space-y-2 flex-1 min-w-[150px]">
              <Label>Status</Label>
              <Select value={acceptance?.status || acceptanceStatus} onValueChange={setAcceptanceStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 flex-1 min-w-[200px]">
              <Label>Conditions / Notes</Label>
              <Input value={acceptanceConditions} onChange={(e) => setAcceptanceConditions(e.target.value)} placeholder="Conditions for acceptance…" />
            </div>
            <Button onClick={async () => {
              try {
                await upsertAcceptance.mutateAsync({ clientId, status: acceptanceStatus, conditions: acceptanceConditions });
                toast({ title: "Acceptance updated" });
              } catch { toast({ title: "Error", variant: "destructive" }); }
            }} disabled={upsertAcceptance.isPending}>
              Save
            </Button>
          </div>
          {acceptance && (
            <div className="text-sm text-muted-foreground">
              Last reviewed: {acceptance.review_date ? new Date(acceptance.review_date).toLocaleDateString() : "—"}
              {" · "}Status: <Badge variant={acceptance.status === "accepted" ? "default" : acceptance.status === "rejected" ? "destructive" : "secondary"}>{acceptance.status}</Badge>
            </div>
          )}
        </CardContent>
      </Card>

      {/* AML Risk Assessment */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Shield className="h-4 w-4" /> AML Risk Assessment
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>AML Risk Classification</Label>
              <Select value={compliance?.aml_risk ?? "low"} onValueChange={(v) => handleComplianceField("aml_risk", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="medium">Medium</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Next Review Date</Label>
              <SavedDateInput aria-label="Next Review Date" value={compliance?.next_review_date} onSave={(date) => handleComplianceField("next_review_date", date)} />
            </div>
          </div>

          <p className="text-sm font-medium mt-4">New Assessment</p>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="flex items-center gap-2">
              <Checkbox checked={amlForm.pepStatus} onCheckedChange={(c) => setAmlForm(f => ({ ...f, pepStatus: !!c }))} />
              <Label className="cursor-pointer">Politically Exposed Person (PEP)</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox checked={amlForm.highRiskCountry} onCheckedChange={(c) => setAmlForm(f => ({ ...f, highRiskCountry: !!c }))} />
              <Label className="cursor-pointer">High-risk country</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox checked={amlForm.complexStructure} onCheckedChange={(c) => setAmlForm(f => ({ ...f, complexStructure: !!c }))} />
              <Label className="cursor-pointer">Complex ownership structure</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox checked={amlForm.cashIntensive} onCheckedChange={(c) => setAmlForm(f => ({ ...f, cashIntensive: !!c }))} />
              <Label className="cursor-pointer">Cash-intensive business</Label>
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Source of Funds</Label>
              <Input value={amlForm.sourceOfFunds} onChange={(e) => setAmlForm(f => ({ ...f, sourceOfFunds: e.target.value }))} placeholder="e.g. Business income, inheritance…" />
            </div>
            <div className="space-y-2">
              <Label>Business Activity</Label>
              <Input value={amlForm.businessActivity} onChange={(e) => setAmlForm(f => ({ ...f, businessActivity: e.target.value }))} placeholder="Description of activities…" />
            </div>
          </div>
          <Textarea value={amlForm.assessorNotes} onChange={(e) => setAmlForm(f => ({ ...f, assessorNotes: e.target.value }))} placeholder="Assessor notes…" className="min-h-[60px]" />
          <div className="flex items-center justify-between">
            <p className="text-sm">Calculated risk: <Badge variant={calculateRisk() === "high" ? "destructive" : calculateRisk() === "medium" ? "secondary" : "default"}>{calculateRisk()}</Badge></p>
            <Button onClick={handleAddAssessment} disabled={addAssessment.isPending} className="gap-2"><Plus className="h-4 w-4" /> Save Assessment</Button>
          </div>

          {assessments.length > 0 && (
            <div className="space-y-2 pt-2 border-t">
              <p className="text-sm font-medium">Assessment History</p>
              {assessments.map((a: any) => (
                <div key={a.id} className="text-sm flex items-center justify-between p-2 rounded-md bg-muted/50">
                  <span>{new Date(a.assessment_date).toLocaleDateString()} — Risk: <Badge variant={a.overall_risk === "high" ? "destructive" : a.overall_risk === "medium" ? "secondary" : "default"}>{a.overall_risk}</Badge></span>
                  <span className="text-xs text-muted-foreground">{[a.pep_status && "PEP", a.high_risk_country && "High-risk country", a.complex_structure && "Complex", a.cash_intensive && "Cash-intensive"].filter(Boolean).join(", ") || "No flags"}</span>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* KYC Documents */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" /> KYC Documents
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label>KYC Verification Status</Label>
            <Select value={compliance?.kyc_status ?? "not_started"} onValueChange={(v) => handleComplianceField("kyc_status", v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="not_started">Not Started</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="verified">Verified</SelectItem>
                <SelectItem value="expired">Expired</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <p className="text-sm font-medium">Add Document</p>
          <div className="flex gap-3 items-end flex-wrap">
            <div className="space-y-2">
              <Label>Type</Label>
              <Select value={kycForm.documentType} onValueChange={(v) => setKycForm(f => ({ ...f, documentType: v }))}>
                <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="passport">Passport</SelectItem>
                  <SelectItem value="eid">eID</SelectItem>
                  <SelectItem value="company_extract">Company Extract</SelectItem>
                  <SelectItem value="proof_of_address">Proof of Address</SelectItem>
                  <SelectItem value="ubo_extract">Extrait registre UBO</SelectItem>
                  <SelectItem value="source_of_funds">Origine des fonds</SelectItem>
                  <SelectItem value="other">Other</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 flex-1 min-w-[120px]">
              <Label>Reference</Label>
              <Input value={kycForm.reference} onChange={(e) => setKycForm(f => ({ ...f, reference: e.target.value }))} placeholder="Doc number…" />
            </div>
            <div className="space-y-2">
              <Label>Expiry</Label>
              <Input type="date" value={kycForm.expiryDate} onChange={(e) => setKycForm(f => ({ ...f, expiryDate: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label>File</Label>
              <Input type="file" onChange={(e) => setKycFile(e.target.files?.[0] || null)} className="w-48" />
            </div>
            <Button onClick={handleAddKycDoc} disabled={addKycDoc.isPending} className="gap-2"><Upload className="h-4 w-4" /> Add</Button>
          </div>

          {kycDocs.length > 0 && (
            <div className="space-y-2 pt-2">
              {kycDocs.map((doc: any) => (
                <div key={doc.id} className="flex items-center justify-between p-3 rounded-md border">
                  <div>
                    <p className="text-sm font-medium">{KYC_TYPE_LABELS[doc.document_type] ?? doc.document_type.replace(/_/g, " ")}</p>
                    <p className="text-xs text-muted-foreground">
                      {doc.reference && `Ref: ${doc.reference} · `}
                      Uploaded: {new Date(doc.upload_date).toLocaleDateString()}
                      {doc.expiry_date && ` · Expires: ${new Date(doc.expiry_date).toLocaleDateString()}`}
                    </p>
                    {doc.notes && <p className="text-xs text-muted-foreground">{doc.notes}</p>}
                  </div>
                  <div className="flex items-center gap-2">
                    {doc.expiry_date && isExpired(doc.expiry_date) && (
                      <Badge variant="destructive" className="gap-1"><AlertTriangle className="h-3 w-3" /> Expired</Badge>
                    )}
                    {doc.file_path && (
                      <Button variant="ghost" size="icon" aria-label="Ouvrir la pièce" onClick={async () => {
                        const { data, error } = await supabase.storage.from("kyc-documents").createSignedUrl(doc.file_path, 300);
                        if (error || !data) { toast({ title: "Fichier inaccessible", variant: "destructive" }); return; }
                        window.open(data.signedUrl, "_blank", "noopener");
                      }}>
                        <ExternalLink className="h-4 w-4" />
                      </Button>
                    )}
                    <Button variant="ghost" size="icon" onClick={() => deleteKycDoc.mutate({ id: doc.id, clientId, filePath: doc.file_path })}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* UBO Register */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Users className="h-4 w-4" /> UBO Register (Beneficial Owners)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-3 items-end flex-wrap">
            <div className="space-y-2 flex-1 min-w-[150px]">
              <Label>Full Name</Label>
              <Input value={uboForm.fullName} onChange={(e) => setUboForm(f => ({ ...f, fullName: e.target.value }))} placeholder="Name…" />
            </div>
            <div className="space-y-2">
              <Label>Nationality</Label>
              <Input value={uboForm.nationality} onChange={(e) => setUboForm(f => ({ ...f, nationality: e.target.value }))} placeholder="BE, FR…" className="w-24" />
            </div>
            <div className="space-y-2">
              <Label>Ownership %</Label>
              <Input type="number" min="0" max="100" step="0.01" value={uboForm.ownershipPercentage} onChange={(e) => setUboForm(f => ({ ...f, ownershipPercentage: e.target.value }))} className="w-24" />
            </div>
            <div className="space-y-2">
              <Label>Date of Birth</Label>
              <Input type="date" value={uboForm.dateOfBirth} onChange={(e) => setUboForm(f => ({ ...f, dateOfBirth: e.target.value }))} />
            </div>
            <Button onClick={handleAddUbo} disabled={addUbo.isPending || !uboForm.fullName.trim()} className="gap-2"><Plus className="h-4 w-4" /> Add</Button>
          </div>

          {ubos.length > 0 && (
            <div className="space-y-2 pt-2">
              {ubos.map((ubo: any) => (
                <div key={ubo.id} className="flex items-center justify-between p-3 rounded-md border">
                  <div>
                    <p className="text-sm font-medium">{ubo.full_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {ubo.nationality && `${ubo.nationality} · `}
                      {ubo.ownership_percentage != null && `${ubo.ownership_percentage}% · `}
                      {ubo.verification_status}
                    </p>
                  </div>
                  <Button variant="ghost" size="icon" onClick={() => deleteUbo.mutate({ id: ubo.id, clientId })}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* GDPR */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">GDPR & Privacy</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="flex items-center gap-2">
              <Checkbox
                checked={compliance?.gdpr_consent ?? false}
                onCheckedChange={(c) => handleComplianceField("gdpr_consent", !!c)}
              />
              <Label className="cursor-pointer">GDPR consent obtained</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                checked={compliance?.privacy_notice_sent ?? false}
                onCheckedChange={(c) => handleComplianceField("privacy_notice_sent", !!c)}
              />
              <Label className="cursor-pointer">Privacy notice sent</Label>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <Label>Privacy Notice Date</Label>
              <SavedDateInput aria-label="Privacy Notice Date" value={compliance?.privacy_notice_date} onSave={(date) => handleComplianceField("privacy_notice_date", date)} />
            </div>
            <div className="space-y-2">
              <Label>Data Retention Expiry</Label>
              <SavedDateInput aria-label="Data Retention Expiry" value={compliance?.retention_expiry_date} onSave={(date) => handleComplianceField("retention_expiry_date", date)} />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Checkbox
              checked={compliance?.data_retention_reviewed ?? false}
              onCheckedChange={(c) => handleComplianceField("data_retention_reviewed", !!c)}
            />
            <Label className="cursor-pointer">Data retention review completed</Label>
          </div>

          {/* Data Subject Requests */}
          <div className="border-t pt-4 space-y-3">
            <p className="text-sm font-medium">Data Subject Requests</p>
            <div className="flex gap-3 items-end flex-wrap">
              <div className="space-y-2">
                <Label>Type</Label>
                <Select value={gdprForm.requestType} onValueChange={(v) => setGdprForm(f => ({ ...f, requestType: v }))}>
                  <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="access">Access</SelectItem>
                    <SelectItem value="rectification">Rectification</SelectItem>
                    <SelectItem value="erasure">Erasure</SelectItem>
                    <SelectItem value="restriction">Restriction</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 flex-1 min-w-[150px]">
                <Label>Notes</Label>
                <Input value={gdprForm.notes} onChange={(e) => setGdprForm(f => ({ ...f, notes: e.target.value }))} placeholder="Request details…" />
              </div>
              <Button onClick={async () => {
                try {
                  await addGdprRequest.mutateAsync({ clientId, requestType: gdprForm.requestType, notes: gdprForm.notes });
                  setGdprForm({ requestType: "access", notes: "" });
                  toast({ title: "Request created" });
                } catch { toast({ title: "Error", variant: "destructive" }); }
              }} disabled={addGdprRequest.isPending} className="gap-2"><Plus className="h-4 w-4" /> Create</Button>
            </div>

            {gdprRequests.length > 0 && (
              <div className="space-y-2">
                {gdprRequests.map((req: any) => (
                  <div key={req.id} className="flex items-center justify-between p-3 rounded-md border">
                    <div>
                      <p className="text-sm font-medium capitalize">{req.request_type} Request</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(req.request_date).toLocaleDateString()}
                        {req.notes && ` · ${req.notes}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={req.status === "completed" ? "default" : req.status === "in_progress" ? "secondary" : "outline"}>{req.status}</Badge>
                      {req.status !== "completed" && (
                        <Select value={req.status} onValueChange={(v) => updateGdprRequest.mutate({ id: req.id, clientId, status: v })}>
                          <SelectTrigger className="w-28 h-8"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="pending">Pending</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                          </SelectContent>
                        </Select>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
