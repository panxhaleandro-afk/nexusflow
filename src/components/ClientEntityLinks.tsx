import { useState } from "react";
import { Link } from "react-router-dom";
import { type Client, useClients, useUpdateClient } from "@/hooks/useClients";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Link2, Save } from "lucide-react";

export default function ClientEntityLinks({ client }: { client: Client }) {
  const { data: clients = [] } = useClients();
  const update = useUpdateClient();
  const { toast } = useToast();
  const [linked, setLinked] = useState(client.linked_client_id ?? "none");
  const [billing, setBilling] = useState(client.billing_client_id ?? "self");
  const related = clients.filter((c) => c.linked_client_id === client.id || c.billing_client_id === client.id);
  const changed = linked !== (client.linked_client_id ?? "none") || billing !== (client.billing_client_id ?? "self");
  const save = async () => {
    try {
      await update.mutateAsync({ id: client.id, linked_client_id: linked === "none" ? null : linked, billing_client_id: billing === "self" ? null : billing });
      toast({ title: "Liaisons enregistrées" });
    } catch (error) {
      toast({ title: "Liaison impossible", description: error instanceof Error ? error.message : "Veuillez réessayer.", variant: "destructive" });
    }
  };
  return (
    <section className="space-y-4 border-y py-4" aria-label="Entités liées et facturation">
      <h2 className="flex items-center gap-2 font-semibold"><Link2 className="h-4 w-4 text-muted-foreground" /> Entités liées et facturation</h2>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="linked-entity">Entité liée / Administrateur</Label>
          <Select value={linked} onValueChange={setLinked}>
            <SelectTrigger id="linked-entity"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="none">Aucune liaison</SelectItem>{clients.filter((c) => c.id !== client.id).map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div className="space-y-2">
          <Label htmlFor="billing-entity">Facturer au nom de</Label>
          <Select value={billing} onValueChange={setBilling}>
            <SelectTrigger id="billing-entity"><SelectValue /></SelectTrigger>
            <SelectContent><SelectItem value="self">{client.company_name} (ce dossier)</SelectItem>{clients.filter((c) => c.id !== client.id && c.client_type === "business" && !c.billing_client_id).map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
          </Select>
        </div>
      </div>
      {related.length > 0 && <div className="flex flex-wrap gap-x-4 gap-y-2 text-sm">{related.map((c) => <Link key={c.id} className="text-primary underline underline-offset-4" to={`/clients/${c.id}`}>{c.company_name}{c.billing_client_id === client.id ? " · Facturation rattachée" : " · Entité liée"}</Link>)}</div>}
      <Button size="sm" disabled={!changed || update.isPending} onClick={save} className="gap-2"><Save className="h-4 w-4" /> {update.isPending ? "Enregistrement…" : "Enregistrer les liaisons"}</Button>
    </section>
  );
}