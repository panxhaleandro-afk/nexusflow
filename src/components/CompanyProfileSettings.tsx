import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { useCompanyProfile, useUpsertCompanyProfile } from "@/hooks/useCompanyProfile";
import { SPF_BIC, SPF_VA_IBAN, SPF_VAT_IBAN, isValidIban, resolveSpfIban } from "@/lib/vat/spfAccounts";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Building2, Save, Upload, X, FileText, CalendarClock } from "lucide-react";

const DEFAULT_PAYMENT_TERMS = "Paiement à 30 jours à compter de la date de facture, sauf mention contraire.";
const DEFAULT_LATE_PENALTY = "En cas de retard de paiement, un intérêt de retard de 10% par an sera appliqué de plein droit et sans mise en demeure préalable, conformément à la loi du 2 août 2002 concernant la lutte contre le retard de paiement dans les transactions commerciales. Toute somme impayée à l'échéance sera en outre majorée d'une indemnité forfaitaire de 10% du montant dû, avec un minimum de 40,00 €, à titre de dommages et intérêts conventionnels.";
const DEFAULT_LEGAL_MENTIONS = "TVA belge — Assujetti soumis au régime normal de la TVA. Membre de l'ITAA — Institut des conseillers fiscaux et des experts-comptables. Facture conforme à la norme européenne EN 16931.";
const DEFAULT_FOOTER = "Facture conforme EN 16931 — TVA belge applicable";

export function CompanyProfileSettings() {
  const { data: profile, isLoading } = useCompanyProfile();
  const { user } = useAuth();
  const upsert = useUpsertCompanyProfile();
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const [form, setForm] = useState({
    company_name: "Entelechy BE",
    vat_number: "",
    address: "",
    postal_code: "",
    city: "",
    country: "Belgium",
    phone: "",
    email: "",
    iban: "",
    bic: "",
    logo_url: "",
    accent_color: "#B8860B",
    secondary_color: "#1E293B",
    payment_terms: DEFAULT_PAYMENT_TERMS,
    late_penalty_text: DEFAULT_LATE_PENALTY,
    legal_mentions: DEFAULT_LEGAL_MENTIONS,
    footer_text: DEFAULT_FOOTER,
    ago_deadline_days_before: 15,
    default_vat_rate: "",
    vat_registration_date: "",
    spf_vat_iban: SPF_VAT_IBAN,
    spf_vat_bic: SPF_BIC,
    spf_va_iban: SPF_VA_IBAN,
    spf_va_bic: SPF_BIC,
  });

  useEffect(() => {
    if (profile) {
      setForm({
        company_name: profile.company_name || "Entelechy BE",
        vat_number: profile.vat_number || "",
        address: profile.address || "",
        postal_code: profile.postal_code || "",
        city: profile.city || "",
        country: profile.country || "Belgium",
        phone: profile.phone || "",
        email: profile.email || "",
        iban: profile.iban || "",
        bic: profile.bic || "",
        logo_url: profile.logo_url || "",
        accent_color: profile.accent_color || "#B8860B",
        secondary_color: profile.secondary_color || "#1E293B",
        payment_terms: profile.payment_terms || DEFAULT_PAYMENT_TERMS,
        late_penalty_text: profile.late_penalty_text || DEFAULT_LATE_PENALTY,
        legal_mentions: profile.legal_mentions || DEFAULT_LEGAL_MENTIONS,
        footer_text: profile.footer_text || DEFAULT_FOOTER,
        ago_deadline_days_before: profile.ago_deadline_days_before ?? 15,
        default_vat_rate: profile.default_vat_rate != null ? String(profile.default_vat_rate) : "",
        vat_registration_date: profile.vat_registration_date || "",
        spf_vat_iban: resolveSpfIban("vat", null, profile.spf_vat_iban),
        spf_vat_bic: profile.spf_vat_bic || SPF_BIC,
        spf_va_iban: resolveSpfIban("va", null, profile.spf_va_iban),
        spf_va_bic: profile.spf_va_bic || SPF_BIC,
      });
    }
  }, [profile]);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${user.id}/logo.${ext}`;
      const { error: uploadErr } = await supabase.storage
        .from("company-logos")
        .upload(path, file, { upsert: true });
      if (uploadErr) throw uploadErr;
      const { data: urlData } = supabase.storage.from("company-logos").getPublicUrl(path);
      const url = urlData.publicUrl;
      setForm((f) => ({ ...f, logo_url: url }));
      toast({ title: "Logo uploaded" });
    } catch (err: any) {
      toast({ title: "Upload error", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleRemoveLogo = () => setForm((f) => ({ ...f, logo_url: "" }));

  const isAL = /alban/i.test(form.country || "");

  const handleSave = async () => {
    if (!isValidIban(form.spf_vat_iban) || !isValidIban(form.spf_va_iban)) {
      toast({ title: "Compte SPF Finances invalide", description: "Vérifiez les deux numéros IBAN du SPF Finances.", variant: "destructive" });
      return;
    }
    try {
      await upsert.mutateAsync({
        ...form,
        default_vat_rate: form.default_vat_rate === "" ? null : Number(form.default_vat_rate),
        vat_registration_date: form.vat_registration_date || null,
      } as any);
      toast({ title: "Company profile saved" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const update = (field: string, value: string) => setForm((f) => ({ ...f, [field]: value }));

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8 flex justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <Building2 className="h-4 w-4" /> Company Profile
          </CardTitle>
          <CardDescription>
            Your company details appear on generated invoices (seller block)
          </CardDescription>
        </CardHeader>
        <CardContent>
          {/* Logo section */}
          <div className="mb-6 space-y-2">
            <Label>Company Logo</Label>
            <div className="flex items-center gap-4">
              {form.logo_url ? (
                <div className="relative">
                  <img src={form.logo_url} alt="Company logo" className="h-16 w-auto rounded border bg-background object-contain p-1" />
                  <button onClick={handleRemoveLogo} className="absolute -top-2 -right-2 rounded-full bg-destructive p-0.5 text-destructive-foreground">
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="flex h-16 w-24 items-center justify-center rounded border border-dashed text-xs text-muted-foreground">
                  No logo
                </div>
              )}
              <div>
                <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={uploading} className="gap-1">
                  <Upload className="h-3 w-3" /> {uploading ? "Uploading…" : "Upload logo"}
                </Button>
                <p className="text-xs text-muted-foreground mt-1">PNG or JPG, max 2 MB</p>
              </div>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="cp_name">Company Name</Label>
              <Input id="cp_name" value={form.company_name} onChange={(e) => update("company_name", e.target.value)} placeholder="My Company BVBA" maxLength={200} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_country">Pays du cabinet</Label>
              <select id="cp_country" value={isAL ? "Albania" : "Belgium"} onChange={(e) => update("country", e.target.value)} className="flex h-10 w-full rounded-md border border-input bg-background px-3 text-sm">
                <option value="Belgium">Belgique</option>
                <option value="Albania">Albanie</option>
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_vat">{isAL ? "NIPT (TVA)" : "VAT Number"}</Label>
              <Input id="cp_vat" value={form.vat_number} onChange={(e) => update("vat_number", isAL ? e.target.value.toUpperCase() : e.target.value)} placeholder={isAL ? "K12345678L" : "BE0123.456.789"} maxLength={20} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_vat_rate">Taux de TVA par défaut (%)</Label>
              <Input id="cp_vat_rate" type="number" min={0} max={100} step="0.01" value={form.default_vat_rate} onChange={(e) => update("default_vat_rate", e.target.value)} placeholder={isAL ? "20" : "21"} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_vat_date">Date d'assujettissement TVA</Label>
              <Input id="cp_vat_date" type="date" value={form.vat_registration_date} onChange={(e) => update("vat_registration_date", e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_spf_iban">Compte SPF Finances (paiement TVA)</Label>
              <Input id="cp_spf_iban" value={form.spf_vat_iban} onChange={(e) => update("spf_vat_iban", e.target.value.toUpperCase().replace(/\s/g, ""))} maxLength={34} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_spf_bic">BIC SPF Finances</Label>
              <Input id="cp_spf_bic" value={form.spf_vat_bic} onChange={(e) => update("spf_vat_bic", e.target.value.toUpperCase())} maxLength={11} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_spf_va_iban">Compte SPF versements anticipés</Label>
              <Input id="cp_spf_va_iban" value={form.spf_va_iban} onChange={(e) => update("spf_va_iban", e.target.value.toUpperCase().replace(/\s/g, ""))} maxLength={34} />
              <p className="text-xs text-muted-foreground">Utilisé seulement si l'avis ne mentionne pas de compte.</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_spf_va_bic">BIC versements anticipés</Label>
              <Input id="cp_spf_va_bic" value={form.spf_va_bic} onChange={(e) => update("spf_va_bic", e.target.value.toUpperCase())} maxLength={11} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="cp_address">Address</Label>
              <Input id="cp_address" value={form.address} onChange={(e) => update("address", e.target.value)} placeholder="Rue Example 42" maxLength={300} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_postal">Postal Code</Label>
              <Input id="cp_postal" value={form.postal_code} onChange={(e) => update("postal_code", e.target.value)} placeholder="1000" maxLength={10} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_city">City</Label>
              <Input id="cp_city" value={form.city} onChange={(e) => update("city", e.target.value)} placeholder="Brussels" maxLength={100} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_phone">Phone</Label>
              <Input id="cp_phone" value={form.phone} onChange={(e) => update("phone", e.target.value)} placeholder="+32 2 123 45 67" maxLength={20} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_email">Email</Label>
              <Input id="cp_email" type="email" value={form.email} onChange={(e) => update("email", e.target.value)} placeholder="info@company.be" maxLength={255} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_iban">IBAN</Label>
              <Input id="cp_iban" value={form.iban} onChange={(e) => update("iban", e.target.value)} placeholder="BE68 5390 0754 7034" maxLength={34} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_bic">BIC / SWIFT</Label>
              <Input id="cp_bic" value={form.bic} onChange={(e) => update("bic", e.target.value)} placeholder="BBRUBEBB" maxLength={11} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_accent">Couleur accent (facture)</Label>
              <div className="flex items-center gap-2">
                <input type="color" id="cp_accent" value={form.accent_color} onChange={(e) => update("accent_color", e.target.value)} className="h-10 w-10 rounded border cursor-pointer" />
                <span className="text-sm text-muted-foreground">{form.accent_color}</span>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="cp_secondary">Couleur principale (facture)</Label>
              <div className="flex items-center gap-2">
                <input type="color" id="cp_secondary" value={form.secondary_color} onChange={(e) => update("secondary_color", e.target.value)} className="h-10 w-10 rounded border cursor-pointer" />
                <span className="text-sm text-muted-foreground">{form.secondary_color}</span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Legal mentions card */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" /> Mentions légales (factures)
          </CardTitle>
          <CardDescription>
            Textes affichés en bas de chaque facture PDF générée
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="cp_payment_terms">Conditions de paiement</Label>
            <Textarea
              id="cp_payment_terms"
              value={form.payment_terms}
              onChange={(e) => update("payment_terms", e.target.value)}
              rows={2}
              placeholder="Ex : Paiement à 30 jours…"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cp_late_penalty">Pénalités de retard</Label>
            <Textarea
              id="cp_late_penalty"
              value={form.late_penalty_text}
              onChange={(e) => update("late_penalty_text", e.target.value)}
              rows={4}
              placeholder="Ex : En cas de retard de paiement…"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cp_legal">Mentions légales</Label>
            <Textarea
              id="cp_legal"
              value={form.legal_mentions}
              onChange={(e) => update("legal_mentions", e.target.value)}
              rows={3}
              placeholder="Ex : TVA belge — Assujetti soumis au régime normal…"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="cp_footer">Texte de pied de page</Label>
            <Input
              id="cp_footer"
              value={form.footer_text}
              onChange={(e) => update("footer_text", e.target.value)}
              placeholder="Ex : Facture conforme EN 16931…"
              maxLength={200}
            />
          </div>
        </CardContent>
      </Card>

      {/* AGO Settings */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <CalendarClock className="h-4 w-4" /> Assemblée Générale (AGO)
          </CardTitle>
          <CardDescription>
            Configurez le rappel automatique pour les assemblées générales ordinaires de vos clients
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 max-w-xs">
            <Label htmlFor="cp_ago_days">Jours avant la fin du mois de l'AGO</Label>
            <div className="flex items-center gap-3">
              <Input
                id="cp_ago_days"
                type="number"
                min={0}
                max={30}
                value={form.ago_deadline_days_before}
                onChange={(e) => setForm((f) => ({ ...f, ago_deadline_days_before: Math.max(0, Math.min(30, parseInt(e.target.value) || 0)) }))}
                className="w-20"
              />
              <span className="text-sm text-muted-foreground">jours</span>
            </div>
            <p className="text-xs text-muted-foreground">
              La deadline AGO sera créée ce nombre de jours avant le dernier jour du mois prévu. Ex : 15 jours → AGO en juin = deadline le 15 juin.
            </p>
          </div>
        </CardContent>
      </Card>

      <div className="flex justify-end">
        <Button onClick={handleSave} disabled={upsert.isPending} className="gap-2">
          <Save className="h-4 w-4" /> {upsert.isPending ? "Saving…" : "Save Profile"}
        </Button>
      </div>
    </div>
  );
}
