import { useParams, useNavigate } from "react-router-dom";
import {
  useClient,
  useClientMandates,
  useClientCompliance,
  useClientNotes,
  useAddNote,
  useAddMandate,
  useUpsertCompliance,
  useUpdateClient,
} from "@/hooks/useClients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Plus, Building2, Mail, Phone, MapPin, Send } from "lucide-react";
import { useState } from "react";
import { Constants } from "@/integrations/supabase/types";
import type { Database } from "@/integrations/supabase/types";

type MandateType = Database["public"]["Enums"]["mandate_type"];
type MandateStatus = Database["public"]["Enums"]["mandate_status"];
type AmlRisk = Database["public"]["Enums"]["aml_risk"];
type KycStatus = Database["public"]["Enums"]["kyc_status"];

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
  const { toast } = useToast();
  const { data: client, isLoading } = useClient(id);
  const { data: mandates = [] } = useClientMandates(id);
  const { data: compliance } = useClientCompliance(id);
  const { data: notes = [] } = useClientNotes(id);
  const addNote = useAddNote();
  const addMandate = useAddMandate();
  const upsertCompliance = useUpsertCompliance();

  const [noteText, setNoteText] = useState("");
  const [newMandate, setNewMandate] = useState<{ mandate_type: MandateType; status: MandateStatus }>({
    mandate_type: "vat_returns",
    status: "active",
  });

  if (isLoading) {
    return <div className="flex items-center justify-center py-12"><div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" /></div>;
  }

  if (!client) {
    return <div className="py-12 text-center text-muted-foreground">Client not found</div>;
  }

  const handleAddNote = async () => {
    if (!noteText.trim()) return;
    try {
      await addNote.mutateAsync({ clientId: client.id, content: noteText.trim() });
      setNoteText("");
      toast({ title: "Note added" });
    } catch {
      toast({ title: "Error adding note", variant: "destructive" });
    }
  };

  const handleAddMandate = async () => {
    try {
      await addMandate.mutateAsync({ client_id: client.id, ...newMandate });
      toast({ title: "Mandate added" });
    } catch {
      toast({ title: "Error adding mandate", variant: "destructive" });
    }
  };

  const handleComplianceUpdate = async (field: string, value: any) => {
    try {
      await upsertCompliance.mutateAsync({
        client_id: client.id,
        aml_risk: compliance?.aml_risk ?? "low",
        kyc_status: compliance?.kyc_status ?? "not_started",
        gdpr_consent: compliance?.gdpr_consent ?? false,
        ...{ [field]: value },
      });
      toast({ title: "Compliance updated" });
    } catch {
      toast({ title: "Error updating compliance", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <Button variant="ghost" className="gap-2" onClick={() => navigate("/clients")}>
        <ArrowLeft className="h-4 w-4" /> Back to clients
      </Button>

      <div className="flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">{client.company_name}</h1>
          <p className="text-sm text-muted-foreground">{client.vat_number || "No VAT number"}</p>
        </div>
        <Badge variant={client.status === "active" ? "default" : "secondary"}>{client.status}</Badge>
      </div>

      <Tabs defaultValue="overview">
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="mandates">Mandates ({mandates.length})</TabsTrigger>
          <TabsTrigger value="compliance">Compliance</TabsTrigger>
          <TabsTrigger value="notes">Notes ({notes.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4 mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Contact Information</CardTitle></CardHeader>
            <CardContent className="grid gap-4 md:grid-cols-2">
              <div className="flex items-center gap-2 text-sm">
                <Building2 className="h-4 w-4 text-muted-foreground" />
                <span>{client.contact_person || "—"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Mail className="h-4 w-4 text-muted-foreground" />
                <span>{client.email || "—"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Phone className="h-4 w-4 text-muted-foreground" />
                <span>{client.phone || "—"}</span>
              </div>
              <div className="flex items-center gap-2 text-sm">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                <span>{[client.address, client.postal_code, client.city, client.country].filter(Boolean).join(", ") || "—"}</span>
              </div>
            </CardContent>
          </Card>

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
              <CardHeader className="pb-2"><CardTitle className="text-sm text-muted-foreground">KYC Status</CardTitle></CardHeader>
              <CardContent>
                <Badge variant="secondary">{compliance?.kyc_status?.replace("_", " ") || "Not started"}</Badge>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="mandates" className="space-y-4 mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">Add Mandate</CardTitle></CardHeader>
            <CardContent>
              <div className="flex gap-3 items-end">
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
              {mandates.map((m) => (
                <Card key={m.id}>
                  <CardContent className="flex items-center justify-between p-4">
                    <div>
                      <p className="font-medium">{mandateTypeLabels[m.mandate_type as MandateType]}</p>
                      <p className="text-sm text-muted-foreground">
                        Since {new Date(m.created_at).toLocaleDateString()}
                      </p>
                    </div>
                    <Badge variant={m.status === "active" ? "default" : "secondary"}>{m.status}</Badge>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        <TabsContent value="compliance" className="space-y-4 mt-4">
          <Card>
            <CardHeader><CardTitle className="text-base">AML / KYC / GDPR</CardTitle></CardHeader>
            <CardContent className="space-y-6">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>AML Risk Classification</Label>
                  <Select value={compliance?.aml_risk ?? "low"} onValueChange={(v) => handleComplianceUpdate("aml_risk", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="low">Low</SelectItem>
                      <SelectItem value="medium">Medium</SelectItem>
                      <SelectItem value="high">High</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label>KYC Verification</Label>
                  <Select value={compliance?.kyc_status ?? "not_started"} onValueChange={(v) => handleComplianceUpdate("kyc_status", v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="not_started">Not Started</SelectItem>
                      <SelectItem value="in_progress">In Progress</SelectItem>
                      <SelectItem value="verified">Verified</SelectItem>
                      <SelectItem value="expired">Expired</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={compliance?.gdpr_consent ?? false}
                  onCheckedChange={(checked) => handleComplianceUpdate("gdpr_consent", !!checked)}
                />
                <Label className="cursor-pointer">GDPR consent obtained</Label>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notes" className="space-y-4 mt-4">
          <Card>
            <CardContent className="pt-6">
              <div className="flex gap-2">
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
              {notes.map((note) => (
                <Card key={note.id}>
                  <CardContent className="p-4">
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
      </Tabs>
    </div>
  );
}
