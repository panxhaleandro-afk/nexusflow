import { useState, useEffect, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { useCompanyProfile, useUpsertCompanyProfile } from "@/hooks/useCompanyProfile";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Building2, Save, Upload, X } from "lucide-react";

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

  const handleSave = async () => {
    try {
      await upsert.mutateAsync(form);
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
            <Label htmlFor="cp_vat">VAT Number</Label>
            <Input id="cp_vat" value={form.vat_number} onChange={(e) => update("vat_number", e.target.value)} placeholder="BE0123.456.789" maxLength={20} />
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
        <div className="mt-4 flex justify-end">
          <Button onClick={handleSave} disabled={upsert.isPending} className="gap-2">
            <Save className="h-4 w-4" /> {upsert.isPending ? "Saving…" : "Save Profile"}
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
