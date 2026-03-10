import { useState, useMemo } from "react";
import { useClients, useDeleteClient } from "@/hooks/useClients";
import { useNavigate } from "react-router-dom";
import { useSubscription } from "@/hooks/useSubscription";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Plus, Search, Trash2, Eye, User, Building2, Lock, Sparkles, Check } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const PRO_BENEFITS = [
  "Clients illimités",
  "Deadlines & rappels automatiques",
  "Analyses de facturation avancées",
  "Module dépenses & conseiller financier IA",
  "Stockage 2 GB",
];

export default function Clients() {
  const { data: clients = [], isLoading } = useClients();
  const deleteClient = useDeleteClient();
  const navigate = useNavigate();
  const { toast } = useToast();
  const [search, setSearch] = useState("");
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const { isFreemium } = useSubscription();
  const atClientLimit = isFreemium && clients.length >= 2;

  // Group linked clients: show primary rows, hide linked sub-entities
  const displayClients = useMemo(() => {
    const linkedIds = new Set<string>();
    // Collect IDs that are referenced as linked_client_id by another client
    clients.forEach((c: any) => {
      if (c.linked_client_id) {
        linkedIds.add(c.linked_client_id);
      }
    });
    // Show clients that are NOT just a linked sub-entity (unless they also have their own link)
    return clients.filter((c: any) => {
      // If this client is referenced by someone else AND doesn't itself reference another, hide it
      if (linkedIds.has(c.id) && !c.linked_client_id) return false;
      return true;
    });
  }, [clients]);

  // Build a lookup for linked client names
  const clientById = useMemo(() => {
    const map = new Map<string, any>();
    clients.forEach((c) => map.set(c.id, c));
    return map;
  }, [clients]);

  const filtered = displayClients.filter((c: any) =>
    c.company_name.toLowerCase().includes(search.toLowerCase()) ||
    c.vat_number?.toLowerCase().includes(search.toLowerCase()) ||
    c.contact_person?.toLowerCase().includes(search.toLowerCase()) ||
    c.company_number?.toLowerCase().includes(search.toLowerCase())
  );

  const handleDelete = async (id: string) => {
    try {
      await deleteClient.mutateAsync(id);
      toast({ title: "Client deleted" });
    } catch {
      toast({ title: "Error deleting client", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Clients</h1>
          <p className="text-sm text-muted-foreground">{clients.length} client{clients.length !== 1 ? "s" : ""}</p>
        </div>
        <Button onClick={() => atClientLimit ? setShowUpgradeModal(true) : navigate("/clients/new")} className="gap-2">
          {atClientLimit ? <Lock className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {atClientLimit ? "Limite atteinte — Passer au Pro" : "Add client"}
        </Button>
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Search clients…" className="pl-9" value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <div className="rounded-lg border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>VAT / KBO</TableHead>
              <TableHead>Contact</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-24">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">Loading…</TableCell></TableRow>
            ) : filtered.length === 0 ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8 text-muted-foreground">No clients found</TableCell></TableRow>
            ) : (
              filtered.map((client: any) => {
                const linkedClient = client.linked_client_id ? clientById.get(client.linked_client_id) : null;
                const isBusiness = client.client_type === "business";

                return (
                  <TableRow key={client.id} className="cursor-pointer" onClick={() => navigate(`/clients/${client.id}`)}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {isBusiness ? <Building2 className="h-4 w-4 text-muted-foreground shrink-0" /> : <User className="h-4 w-4 text-muted-foreground shrink-0" />}
                        <div>
                          <span>{client.company_name}</span>
                          {linkedClient && (
                            <span className="block text-xs text-muted-foreground">
                              + {linkedClient.company_name} ({(linkedClient as any).client_type === "physical_person" ? "Person" : "Business"})
                            </span>
                          )}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {isBusiness ? "Business" : "Person"}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="text-sm">
                        <span className="font-mono">{client.vat_number || "—"}</span>
                        {(client as any).company_number && (
                          <span className="block text-xs text-muted-foreground font-mono">KBO: {(client as any).company_number}</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>{client.contact_person || "—"}</TableCell>
                    <TableCell>
                      <span className={`text-xs rounded-full px-2 py-0.5 ${client.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>
                        {client.status}
                      </span>
                    </TableCell>
                    <TableCell>
                      <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                        <Button variant="ghost" size="icon" onClick={() => navigate(`/clients/${client.id}`)}>
                          <Eye className="h-4 w-4" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>Delete client?</AlertDialogTitle>
                              <AlertDialogDescription>This will permanently delete {client.company_name} and all associated data.</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>Cancel</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(client.id)}>Delete</AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
      {/* Upgrade confirmation modal */}
      <Dialog open={showUpgradeModal} onOpenChange={setShowUpgradeModal}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mx-auto mb-2 flex h-12 w-12 items-center justify-center rounded-full bg-primary/10">
              <Sparkles className="h-6 w-6 text-primary" />
            </div>
            <DialogTitle className="text-center">Passez au plan Pro</DialogTitle>
            <DialogDescription className="text-center">
              Vous avez atteint la limite de 2 clients du plan Freemium. Débloquez tout le potentiel avec le plan Pro.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            {PRO_BENEFITS.map((benefit) => (
              <div key={benefit} className="flex items-center gap-2 text-sm">
                <Check className="h-4 w-4 text-primary shrink-0" />
                <span>{benefit}</span>
              </div>
            ))}
          </div>
          <p className="text-center text-sm font-medium text-primary">
            7 €/mois — Essai gratuit 14 jours
          </p>
          <DialogFooter className="flex-col gap-2 sm:flex-col">
            <Button className="w-full gap-2" onClick={() => { setShowUpgradeModal(false); navigate("/settings"); }}>
              <Sparkles className="h-4 w-4" />
              Commencer l'essai gratuit
            </Button>
            <Button variant="ghost" className="w-full" onClick={() => setShowUpgradeModal(false)}>
              Plus tard
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
