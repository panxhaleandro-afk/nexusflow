import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { useCreateClient, useClients, useUpdateClient } from "@/hooks/useClients";
import { useSubscription } from "@/hooks/useSubscription";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft, Building2, User } from "lucide-react";
import ClientAIExtractor from "@/components/ClientAIExtractor";
import BceLookupButton from "@/components/BceLookupButton";

const LEGAL_FORM_MAP: Record<string, string> = {
  "société à responsabilité limitée": "SRL",
  "société anonyme": "SA",
  "société coopérative": "SC",
  "société en nom collectif": "SNC",
  "société en commandite simple": "SCS",
  "société en commandite par actions": "SCA",
  "association sans but lucratif": "ASBL",
  "association internationale sans but lucratif": "AISBL",
  "fondation": "Fondation",
  "entreprise individuelle": "Entreprise individuelle",
  "société simple": "Société simple",
  "groupement d'intérêt économique": "GIE",
  "société européenne": "SE",
};

function normalizeLegalForm(raw: string | undefined): string {
  if (!raw) return "";
  const known = Object.keys(LEGAL_FORM_MAP);
  const lower = raw.toLowerCase().trim();
  for (const k of known) {
    if (lower.includes(k)) return LEGAL_FORM_MAP[k];
  }
  // If already a short form like "SA", "SRL", return as-is if it matches
  const upper = raw.trim().toUpperCase();
  const values = Object.values(LEGAL_FORM_MAP);
  const match = values.find(v => v.toUpperCase() === upper);
  return match || raw.trim();
}

export default function ClientNew() {
  const navigate = useNavigate();
  const createClient = useCreateClient();
  const updateClient = useUpdateClient();
  const { data: existingClients = [] } = useClients();
  const { clientLimit } = useSubscription();
  const { toast } = useToast();

  // Redirect if at client limit
  useEffect(() => {
    if (existingClients.length >= clientLimit) {
      toast({ title: "Limite atteinte", description: `Votre offre est limitée à ${clientLimit} clients. Choisissez une offre adaptée pour en ajouter plus.`, variant: "destructive" });
      navigate("/clients");
    }
  }, [clientLimit, existingClients.length, navigate, toast]);
  const [form, setForm] = useState({
    company_name: "",
    vat_number: "",
    address: "",
    city: "",
    postal_code: "",
    country: "Belgium",
    email: "",
    phone: "",
    contact_person: "",
    status: "active",
    client_type: "business",
    linked_client_id: "",
    vat_frequency: "quarterly",
    date_of_birth: "",
    company_number: "",
    nace_codes: "",
    tax_regime: "",
    intervat_access: "",
    myminfin_access: "",
    payment_delay_days: "30",
    ago_month: "",
    legal_form: "",
    start_date: "",
  });

  const deriveVat = (companyNum: string) => "BE" + companyNum.replace(/[\.\s-]/g, "");

  const update = (field: string, value: string) => setForm((prev) => {
    const next = { ...prev, [field]: value };
    if (next.country === "Albania") {
      if (field === "company_number" && value) next.vat_number = value.toUpperCase().replace(/\s/g, "");
      if (field === "vat_number" && value && !next.company_number) next.company_number = value.toUpperCase().replace(/\s/g, "");
      return next;
    }
    if (field === "company_number" && value) {
      next.vat_number = deriveVat(value);
    }
    if (field === "vat_number" && value && !next.company_number) {
      const digits = value.replace(/^BE/i, "").replace(/[\.\s-]/g, "");
      if (digits.length >= 9) {
        next.company_number = digits.replace(/(\d{4})(\d{3})(\d{3})/, "$1.$2.$3");
      }
    }
    return next;
  });

  const isBusiness = form.client_type === "business";
  const isAlbania = form.country === "Albania";
  const NIPT_RE = /^[A-Z]\d{8}[A-Z]$/;

  const linkableClients = existingClients.filter((c) => {
    const oppositeType = isBusiness ? "physical_person" : "business";
    return (c as any).client_type === oppositeType && !(c as any).linked_client_id;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isAlbania && form.vat_number && !NIPT_RE.test(form.vat_number.trim().toUpperCase())) {
      toast({ title: "NIPT invalide", description: "Format attendu : 1 lettre, 8 chiffres, 1 lettre (ex. K12345678L).", variant: "destructive" });
      return;
    }
    try {
      const { linked_client_id, date_of_birth, nace_codes, payment_delay_days, ago_month, legal_form, start_date, ...rest } = form;
      const client = await createClient.mutateAsync({
        ...rest,
        linked_client_id: linked_client_id || null,
        date_of_birth: date_of_birth || null,
        nace_codes: nace_codes ? nace_codes.split(",").map((s) => s.trim()).filter(Boolean) : null,
        company_number: rest.company_number || null,
        tax_regime: rest.tax_regime || null,
        intervat_access: rest.intervat_access || null,
        myminfin_access: rest.myminfin_access || null,
        payment_delay_days: parseInt(payment_delay_days) || 30,
        ago_month: ago_month || null,
        legal_form: legal_form || null,
        start_date: start_date || null,
      });
      if (linked_client_id) {
        await updateClient.mutateAsync({ id: linked_client_id, linked_client_id: client.id });
      }
      toast({ title: "Client created" });
      navigate(`/clients/${client.id}`);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 max-w-2xl">
      <Button variant="ghost" className="gap-2" onClick={() => navigate("/clients")}>
        <ArrowLeft className="h-4 w-4" /> Back to clients
      </Button>

      {!isAlbania && <BceLookupButton
        onExtracted={(data) => setForm((prev) => {
          const next = { ...prev, ...data };
          if (data.legal_form) {
            next.legal_form = normalizeLegalForm(data.legal_form);
          }
          // Sync company_number ↔ vat_number
          if (data.company_number && !data.vat_number) {
            next.vat_number = "BE" + data.company_number.replace(/[\.\s-]/g, "");
          }
          if (data.vat_number && !data.company_number) {
            const digits = data.vat_number.replace(/^BE/i, "").replace(/[\.\s-]/g, "");
            if (digits.length >= 9) next.company_number = digits.replace(/(\d{4})(\d{3})(\d{3})/, "$1.$2.$3");
          }
          return next;
        })}
        initialNumber={form.company_number}
      />}
      <ClientAIExtractor onExtracted={(data) => setForm((prev) => ({ ...prev, ...data }))} />

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Section 1: Type & Identity */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              {isBusiness ? <Building2 className="h-5 w-5" /> : <User className="h-5 w-5" />}
              {isBusiness ? "New Business Client" : "New Physical Person"}
            </CardTitle>
            <CardDescription>Basic identification and type</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>Pays</Label>
              <Select value={form.country === "Albania" ? "Albania" : form.country === "Belgium" ? "Belgium" : "other"} onValueChange={(v) => setForm((p) => ({ ...p, country: v === "other" ? "" : v, vat_frequency: v === "Albania" ? "monthly" : p.vat_frequency }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="Belgium">Belgique</SelectItem>
                  <SelectItem value="Albania">Albanie</SelectItem>
                  <SelectItem value="other">Autre</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Client type</Label>
                <Select value={form.client_type} onValueChange={(v) => { update("client_type", v); update("linked_client_id", ""); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="business">Business</SelectItem>
                    <SelectItem value="physical_person">Physical Person (Freelancer / Sole-trader)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <Select value={form.status} onValueChange={(v) => update("status", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>{isBusiness ? "Company name" : "Full name"} *</Label>
                <Input value={form.company_name} onChange={(e) => update("company_name", e.target.value)} required />
              </div>
              {isBusiness ? (
                <div className="space-y-2">
                  <Label>{isAlbania ? "NIPT (QKB)" : "Company number (KBO/BCE)"}</Label>
                  <Input placeholder={isAlbania ? "K12345678L" : "0123.456.789"} value={form.company_number} onChange={(e) => update("company_number", e.target.value)} />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Date of birth</Label>
                  <Input type="date" value={form.date_of_birth} onChange={(e) => update("date_of_birth", e.target.value)} />
                </div>
              )}
            </div>

            {isBusiness && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Forme juridique</Label>
                  <Select value={form.legal_form || "none"} onValueChange={(v) => update("legal_form", v === "none" ? "" : v)}>
                    <SelectTrigger><SelectValue placeholder="Non définie" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Non définie</SelectItem>
                      <SelectItem value="SRL">SRL</SelectItem>
                      <SelectItem value="SA">SA</SelectItem>
                      <SelectItem value="SC">SC</SelectItem>
                      <SelectItem value="SNC">SNC</SelectItem>
                      <SelectItem value="SCS">SCS</SelectItem>
                      <SelectItem value="SCA">SCA</SelectItem>
                      <SelectItem value="ASBL">ASBL</SelectItem>
                      <SelectItem value="AISBL">AISBL</SelectItem>
                      <SelectItem value="Fondation">Fondation</SelectItem>
                      <SelectItem value="Entreprise individuelle">Entreprise individuelle</SelectItem>
                      <SelectItem value="Société simple">Société simple</SelectItem>
                      <SelectItem value="GIE">GIE</SelectItem>
                      <SelectItem value="SE">SE (Société Européenne)</SelectItem>
                      <SelectItem value="SH.P.K.">SH.P.K. (Albanie – SARL)</SelectItem>
                      <SelectItem value="SH.A.">SH.A. (Albanie – SA)</SelectItem>
                      <SelectItem value="Person Fizik">Person Fizik (Albanie – indépendant)</SelectItem>
                      <SelectItem value="OJF">OJF (Albanie – ASBL)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>{isAlbania ? "NIPT (TVA albanaise)" : isBusiness ? "VAT number" : "National register / VAT"}</Label>
                <Input placeholder={isAlbania ? "K12345678L" : "BE0123.456.789"} value={form.vat_number} onChange={(e) => update("vat_number", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Link to {isBusiness ? "physical person" : "business"}</Label>
                <Select value={form.linked_client_id || "none"} onValueChange={(v) => update("linked_client_id", v === "none" ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="None" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">None</SelectItem>
                    {linkableClients.map((c) => (
                      <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Date of birth for businesses (optional), company number for persons (optional) */}
            {isBusiness && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Date of birth (representative)</Label>
                  <Input type="date" value={form.date_of_birth} onChange={(e) => update("date_of_birth", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Date de début d'activité</Label>
                  <Input type="date" value={form.start_date} onChange={(e) => update("start_date", e.target.value)} />
                </div>
              </div>
            )}
            {!isBusiness && (
              <div className="grid gap-4 md:grid-cols-2">
                <div className="space-y-2">
                  <Label>Company number (if applicable)</Label>
                  <Input placeholder="0123.456.789" value={form.company_number} onChange={(e) => update("company_number", e.target.value)} />
                </div>
                <div className="space-y-2">
                  <Label>Date de début d'activité</Label>
                  <Input type="date" value={form.start_date} onChange={(e) => update("start_date", e.target.value)} />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Section 2: Contact Details */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Contact Details</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Contact person</Label>
                <Input value={form.contact_person} onChange={(e) => update("contact_person", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={form.phone} onChange={(e) => update("phone", e.target.value)} />
              </div>
            </div>

            <Separator />

            <div className="space-y-2">
              <Label>Address</Label>
              <Input value={form.address} onChange={(e) => update("address", e.target.value)} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Postal code</Label>
                <Input value={form.postal_code} onChange={(e) => update("postal_code", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>City</Label>
                <Input value={form.city} onChange={(e) => update("city", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Country</Label>
                <Input value={form.country} onChange={(e) => update("country", e.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: Tax & Fiscal */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Tax & Fiscal Configuration</CardTitle>
            <CardDescription>VAT frequency, NACE codes, tax regime, and e-government access</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>VAT declaration frequency</Label>
                <Select value={form.vat_frequency} onValueChange={(v) => update("vat_frequency", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly</SelectItem>
                    <SelectItem value="quarterly">Quarterly</SelectItem>
                    <SelectItem value="none">None (no VAT)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Tax regime</Label>
                <Input placeholder="e.g. Normal, Forfait, Micro" value={form.tax_regime} onChange={(e) => update("tax_regime", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>NACE codes</Label>
                <Input placeholder="62010, 69201" value={form.nace_codes} onChange={(e) => update("nace_codes", e.target.value)} />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Délai de paiement (jours)</Label>
                <Input type="number" min={0} max={365} value={form.payment_delay_days} onChange={(e) => update("payment_delay_days", e.target.value)} placeholder="30" />
              </div>
              {isBusiness && (
                <div className="space-y-2">
                  <Label>Mois de l'AGO</Label>
                  <Select value={form.ago_month || "none"} onValueChange={(v) => update("ago_month", v === "none" ? "" : v)}>
                    <SelectTrigger><SelectValue placeholder="Non défini" /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Non défini</SelectItem>
                      <SelectItem value="janvier">Janvier</SelectItem>
                      <SelectItem value="février">Février</SelectItem>
                      <SelectItem value="mars">Mars</SelectItem>
                      <SelectItem value="avril">Avril</SelectItem>
                      <SelectItem value="mai">Mai</SelectItem>
                      <SelectItem value="juin">Juin</SelectItem>
                      <SelectItem value="juillet">Juillet</SelectItem>
                      <SelectItem value="août">Août</SelectItem>
                      <SelectItem value="septembre">Septembre</SelectItem>
                      <SelectItem value="octobre">Octobre</SelectItem>
                      <SelectItem value="novembre">Novembre</SelectItem>
                      <SelectItem value="décembre">Décembre</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>

            <Separator />

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Intervat access</Label>
                <Input placeholder="e.g. Mandate via Isabel, token" value={form.intervat_access} onChange={(e) => update("intervat_access", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>MyMinfin access</Label>
                <Input placeholder="e.g. eID mandate, certificate" value={form.myminfin_access} onChange={(e) => update("myminfin_access", e.target.value)} />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Submit */}
        <div className="flex gap-2">
          <Button type="submit" disabled={createClient.isPending}>
            {createClient.isPending ? "Creating…" : "Create client"}
          </Button>
          <Button type="button" variant="outline" onClick={() => navigate("/clients")}>Cancel</Button>
        </div>
      </form>
    </div>
  );
}
