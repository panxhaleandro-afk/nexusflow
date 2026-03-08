import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useCreateClient } from "@/hooks/useClients";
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
  });

  const update = (field: string, value: string) => setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const client = await createClient.mutateAsync(form);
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
                <Label htmlFor="company_name">Company name *</Label>
                <Input id="company_name" value={form.company_name} onChange={(e) => update("company_name", e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="vat_number">VAT number</Label>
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
