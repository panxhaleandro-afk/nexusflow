import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCreateClient, useClients, useUpdateClient } from "@/hooks/useClients";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { ArrowLeft } from "lucide-react";

export default function ClientNew() {
  const navigate = useNavigate();
  const createClient = useCreateClient();
  const updateClient = useUpdateClient();
  const { data: existingClients = [] } = useClients();
  const { toast } = useToast();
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
  });

  const update = (field: string, value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  // Filter linkable clients: only show the opposite type that aren't already linked
  const linkableClients = existingClients.filter((c) => {
    const oppositeType = form.client_type === "business" ? "physical_person" : "business";
    return (c as any).client_type === oppositeType && !(c as any).linked_client_id;
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const { linked_client_id, date_of_birth, nace_codes, ...rest } = form;
      const client = await createClient.mutateAsync({
        ...rest,
        linked_client_id: linked_client_id || null,
        date_of_birth: date_of_birth || null,
        nace_codes: nace_codes ? nace_codes.split(",").map((s) => s.trim()).filter(Boolean) : null,
        company_number: rest.company_number || null,
        tax_regime: rest.tax_regime || null,
        intervat_access: rest.intervat_access || null,
        myminfin_access: rest.myminfin_access || null,
      });
      // If linking, update the other client to point back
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

      <Card>
        <CardHeader>
          <CardTitle>New Client</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="client_type">Client type</Label>
                <Select value={form.client_type} onValueChange={(v) => { update("client_type", v); update("linked_client_id", ""); }}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="business">Business</SelectItem>
                    <SelectItem value="physical_person">Physical Person (Freelancer / Sole-trader)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="linked_client_id">Link to {form.client_type === "business" ? "physical person" : "business"}</Label>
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

            <div className="space-y-2 max-w-xs">
              <Label htmlFor="vat_frequency">VAT declaration frequency</Label>
              <Select value={form.vat_frequency} onValueChange={(v) => update("vat_frequency", v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="monthly">Monthly</SelectItem>
                  <SelectItem value="quarterly">Quarterly</SelectItem>
                  <SelectItem value="none">None (no VAT)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="company_name">{form.client_type === "physical_person" ? "Full name" : "Company name"} *</Label>
                <Input id="company_name" value={form.company_name} onChange={(e) => update("company_name", e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="company_number">Company number (KBO/BCE)</Label>
                <Input id="company_number" placeholder="0123.456.789" value={form.company_number} onChange={(e) => update("company_number", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="date_of_birth">Date of birth</Label>
                <Input id="date_of_birth" type="date" value={form.date_of_birth} onChange={(e) => update("date_of_birth", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="vat_number">{form.client_type === "physical_person" ? "National register / VAT" : "VAT number"}</Label>
                <Input id="vat_number" placeholder="BE0123.456.789" value={form.vat_number} onChange={(e) => update("vat_number", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="contact_person">Contact person</Label>
                <Input id="contact_person" value={form.contact_person} onChange={(e) => update("contact_person", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" value={form.email} onChange={(e) => update("email", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="phone">Phone</Label>
                <Input id="phone" value={form.phone} onChange={(e) => update("phone", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="status">Status</Label>
                <Select value={form.status} onValueChange={(v) => update("status", v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="active">Active</SelectItem>
                    <SelectItem value="inactive">Inactive</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="nace_codes">NACE codes (comma separated)</Label>
              <Input id="nace_codes" placeholder="62010, 69201" value={form.nace_codes} onChange={(e) => update("nace_codes", e.target.value)} />
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="tax_regime">Tax regime</Label>
                <Input id="tax_regime" placeholder="e.g. Normal, Forfait, Micro" value={form.tax_regime} onChange={(e) => update("tax_regime", e.target.value)} />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="address">Address</Label>
              <Input id="address" value={form.address} onChange={(e) => update("address", e.target.value)} />
            </div>
            <div className="grid gap-4 md:grid-cols-3">
              <div className="space-y-2">
                <Label htmlFor="postal_code">Postal code</Label>
                <Input id="postal_code" value={form.postal_code} onChange={(e) => update("postal_code", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="city">City</Label>
                <Input id="city" value={form.city} onChange={(e) => update("city", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="country">Country</Label>
                <Input id="country" value={form.country} onChange={(e) => update("country", e.target.value)} />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="intervat_access">Intervat access details</Label>
                <Input id="intervat_access" placeholder="e.g. Mandate via Isabel, token" value={form.intervat_access} onChange={(e) => update("intervat_access", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="myminfin_access">MyMinfin access details</Label>
                <Input id="myminfin_access" placeholder="e.g. eID mandate" value={form.myminfin_access} onChange={(e) => update("myminfin_access", e.target.value)} />
              </div>
            </div>

            <div className="flex gap-2 pt-4">
              <Button type="submit" disabled={createClient.isPending}>
                {createClient.isPending ? "Creating…" : "Create client"}
              </Button>
              <Button type="button" variant="outline" onClick={() => navigate("/clients")}>Cancel</Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
