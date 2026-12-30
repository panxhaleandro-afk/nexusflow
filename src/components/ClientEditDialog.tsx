import { useState, useEffect } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { useUpdateClient, type Client } from "@/hooks/useClients";
import { useToast } from "@/hooks/use-toast";

interface ClientEditDialogProps {
  client: Client;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function ClientEditDialog({ client, open, onOpenChange }: ClientEditDialogProps) {
  const updateClient = useUpdateClient();
  const { toast } = useToast();

  const [form, setForm] = useState({
    company_name: "",
    vat_number: "",
    address: "",
    city: "",
    postal_code: "",
    country: "",
    email: "",
    phone: "",
    contact_person: "",
    status: "active",
    client_type: "business",
    vat_frequency: "",
    preferred_language: "fr",
    vat_payment_reference: "",
    va_payment_reference: "",
    date_of_birth: "",
    company_number: "",
    nace_codes: "",
    tax_regime: "",
    intervat_access: "",
    myminfin_access: "",
    payment_delay_days: "30",
    peppol_endpoint_id: "",
    ago_month: "",
    legal_form: "",
    start_date: "",
  });

  useEffect(() => {
    if (client && open) {
      setForm({
        company_name: client.company_name || "",
        vat_number: client.vat_number || "",
        address: client.address || "",
        city: client.city || "",
        postal_code: client.postal_code || "",
        country: client.country || "Belgium",
        email: client.email || "",
        phone: client.phone || "",
        contact_person: client.contact_person || "",
        status: client.status || "active",
        client_type: client.client_type || "business",
        vat_frequency: client.vat_frequency || "", // unknown stays unknown
        preferred_language: (client as any).preferred_language || "fr",
        vat_payment_reference: (client as any).vat_payment_reference || "",
        va_payment_reference: (client as any).va_payment_reference || "",
        date_of_birth: client.date_of_birth || "",
        company_number: client.company_number || "",
        nace_codes: client.nace_codes?.join(", ") || "",
        tax_regime: client.tax_regime || "",
        intervat_access: client.intervat_access || "",
        myminfin_access: client.myminfin_access || "",
        payment_delay_days: String(client.payment_delay_days ?? 30),
        peppol_endpoint_id: client.peppol_endpoint_id || "",
        ago_month: (client as any).ago_month || "",
        legal_form: (client as any).legal_form || "",
        start_date: (client as any).start_date || "",
      });
    }
  }, [client, open]);

  const deriveVat = (companyNum: string) => "BE" + companyNum.replace(/[.\s-]/g, "");

  const update = (field: string, value: string) => setForm((prev) => {
    const next = { ...prev, [field]: value };
    if (/^alban/i.test(next.country)) {
      if (field === "company_number" && value) next.vat_number = value.toUpperCase().replace(/\s/g, "");
      if (field === "vat_number" && value && !next.company_number) next.company_number = value.toUpperCase().replace(/\s/g, "");
      return next;
    }
    if (field === "company_number" && value) {
      next.vat_number = deriveVat(value);
    }
    if (field === "vat_number" && value && !next.company_number) {
      const digits = value.replace(/^BE/i, "").replace(/[.\s-]/g, "");
      if (digits.length >= 9) {
        next.company_number = digits.replace(/(\d{4})(\d{3})(\d{3})/, "$1.$2.$3");
      }
    }
    return next;
  });
  const isBusiness = form.client_type === "business";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateClient.mutateAsync({
        id: client.id,
        company_name: form.company_name,
        vat_number: form.vat_number || null,
        address: form.address || null,
        city: form.city || null,
        postal_code: form.postal_code || null,
        country: form.country || null,
        email: form.email || null,
        phone: form.phone || null,
        contact_person: form.contact_person || null,
        status: form.status,
        client_type: form.client_type,
        vat_frequency: form.vat_frequency || null,
        preferred_language: form.preferred_language || "fr",
        vat_payment_reference: form.vat_payment_reference ? form.vat_payment_reference.replace(/[^0-9]/g, "") : null,
        va_payment_reference: form.va_payment_reference ? form.va_payment_reference.replace(/[^0-9]/g, "") : null,
        date_of_birth: form.date_of_birth || null,
        company_number: form.company_number || null,
        nace_codes: form.nace_codes ? form.nace_codes.split(",").map((s) => s.trim()).filter(Boolean) : null,
        tax_regime: form.tax_regime || null,
        intervat_access: form.intervat_access || null,
        myminfin_access: form.myminfin_access || null,
        payment_delay_days: parseInt(form.payment_delay_days) || 30,
        peppol_endpoint_id: form.peppol_endpoint_id || null,
        ago_month: form.ago_month || null,
        legal_form: form.legal_form || null,
        start_date: form.start_date || null,
      });
      toast({ title: "Client mis à jour" });
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Modifier le client</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-6">
          {/* Identity */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground">Identification</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Type de client</Label>
                <Select value={form.client_type} onValueChange={(v) => update("client_type", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="business">Entreprise</SelectItem>
                    <SelectItem value="physical_person">Personne physique</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Statut</Label>
                <Select value={form.status} onValueChange={(v) => update("status", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Actif</SelectItem>
                    <SelectItem value="inactive">Inactif</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>{isBusiness ? "Nom de l'entreprise" : "Nom complet"} *</Label>
                <Input value={form.company_name} onChange={(e) => update("company_name", e.target.value)} required />
              </div>
              {isBusiness ? (
                <div className="space-y-2">
                  <Label>Numéro d'entreprise (KBO/BCE)</Label>
                  <Input placeholder="0123.456.789" value={form.company_number} onChange={(e) => update("company_number", e.target.value)} />
                </div>
              ) : (
                <div className="space-y-2">
                  <Label>Date de naissance</Label>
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
                <Label>Numéro de TVA</Label>
                <Input placeholder="BE0123.456.789" value={form.vat_number} onChange={(e) => update("vat_number", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Peppol Endpoint ID</Label>
                <Input placeholder="0208:0123456789" value={form.peppol_endpoint_id} onChange={(e) => update("peppol_endpoint_id", e.target.value)} />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Date de début d'activité</Label>
                <Input type="date" value={form.start_date} onChange={(e) => update("start_date", e.target.value)} />
              </div>
            </div>
          </div>

          <Separator />

          {/* Contact */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground">Coordonnées</h3>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label>Personne de contact</Label>
                <Input value={form.contact_person} onChange={(e) => update("contact_person", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={(e) => update("email", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Téléphone</Label>
                <Input value={form.phone} onChange={(e) => update("phone", e.target.value)} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Adresse</Label>
              <Input value={form.address} onChange={(e) => update("address", e.target.value)} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Code postal</Label>
                <Input value={form.postal_code} onChange={(e) => update("postal_code", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Ville</Label>
                <Input value={form.city} onChange={(e) => update("city", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Pays</Label>
                <Input value={form.country} onChange={(e) => update("country", e.target.value)} />
              </div>
            </div>
          </div>

          <Separator />

          {/* Tax & Fiscal */}
          <div className="space-y-4">
            <h3 className="text-sm font-medium text-muted-foreground">Fiscal</h3>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Fréquence TVA</Label>
                <Select value={form.vat_frequency} onValueChange={(v) => v && update("vat_frequency", v)}>
                  <SelectTrigger aria-label="Fréquence TVA"><SelectValue placeholder="À compléter" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Mensuelle</SelectItem>
                    <SelectItem value="quarterly">Trimestrielle</SelectItem>
                    <SelectItem value="none">Aucune</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Langue de communication</Label>
                <Select value={form.preferred_language} onValueChange={(v) => update("preferred_language", v)}>
                  <SelectTrigger aria-label="Langue de communication"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fr">Français</SelectItem>
                    <SelectItem value="nl">Nederlands</SelectItem>
                    <SelectItem value="en">English</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="client_vat_ogm">Communication structurée TVA</Label>
                <Input id="client_vat_ogm" placeholder="+++000/0000/00000+++" value={form.vat_payment_reference} onChange={(e) => update("vat_payment_reference", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="client_va_ogm">Communication structurée VA</Label>
                <Input id="client_va_ogm" placeholder="+++000/0000/00000+++" value={form.va_payment_reference} onChange={(e) => update("va_payment_reference", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Régime fiscal</Label>
                <Input placeholder="Normal, Forfait, Micro" value={form.tax_regime} onChange={(e) => update("tax_regime", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Codes NACE</Label>
                <Input placeholder="62010, 69201" value={form.nace_codes} onChange={(e) => update("nace_codes", e.target.value)} />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label>Délai de paiement (jours)</Label>
                <Input type="number" min={0} max={365} value={form.payment_delay_days} onChange={(e) => update("payment_delay_days", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Accès Intervat</Label>
                <Input value={form.intervat_access} onChange={(e) => update("intervat_access", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Accès MyMinfin</Label>
                <Input value={form.myminfin_access} onChange={(e) => update("myminfin_access", e.target.value)} />
              </div>
            </div>
            {isBusiness && (
              <div className="grid gap-4 md:grid-cols-3">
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
              </div>
            )}
          </div>

          <div className="flex gap-2 justify-end">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
            <Button type="submit" disabled={updateClient.isPending}>
              {updateClient.isPending ? "Enregistrement…" : "Enregistrer"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
