import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { useFirmMembers, useFirmAction } from "@/hooks/useFirm";
import { useUserRole } from "@/hooks/useUserRole";
import { ROLE_LABELS, type AppRole } from "@/lib/roles";
import { Trash2, UserPlus } from "lucide-react";

const ROLES: AppRole[] = ["partner", "manager", "collaborator", "admin"];

export default function FirmTeamCard() {
  const { data: members = [] } = useFirmMembers();
  const { data: role } = useUserRole();
  const action = useFirmAction();
  const { toast } = useToast();
  const [email, setEmail] = useState("");
  const [newRole, setNewRole] = useState<AppRole>("collaborator");
  const canManage = role !== "collaborator" && role !== "manager";

  const run = async (body: Record<string, unknown>, ok: string) => {
    try { await action.mutateAsync(body); toast({ title: ok }); setEmail(""); }
    catch (e: any) { toast({ title: "Action impossible", description: e.message, variant: "destructive" }); }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle>Équipe du cabinet</CardTitle>
        <CardDescription>L'associé voit les clients, heures, frais et factures de tous les membres et valide leurs heures.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {canManage && (
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1"><Label htmlFor="team-email">E-mail</Label><Input id="team-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="w-64" /></div>
            <div className="space-y-1"><Label>Rôle</Label>
              <Select value={newRole} onValueChange={(v) => setNewRole(v as AppRole)}>
                <SelectTrigger className="w-40" aria-label="Rôle du membre"><SelectValue /></SelectTrigger>
                <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <Button className="gap-2" disabled={!email || action.isPending} onClick={() => run({ action: "invite", email, role: newRole, redirectTo: `${window.location.origin}/login` }, "Invitation créée. La personne doit l'accepter dans NexusFlow.")}>
              <UserPlus className="h-4 w-4" /> Inviter
            </Button>
          </div>
        )}
        {members.length === 0 ? <p className="text-sm text-muted-foreground">Aucun membre pour l'instant.</p> : (
          <ul className="divide-y">
            {members.map((m) => (
              <li key={m.id} className="flex items-center gap-3 py-2 text-sm">
                <span className="flex-1">{m.email}</span>
                {m.status === "invited" && <Badge variant="outline">En attente</Badge>}
                {canManage ? (
                  <Select value={m.role} onValueChange={(v) => run({ action: "role", memberId: m.id, role: v }, "Rôle modifié")}>
                    <SelectTrigger className="w-40 h-8" aria-label={`Rôle de ${m.email}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{ROLES.map((r) => <SelectItem key={r} value={r}>{ROLE_LABELS[r]}</SelectItem>)}</SelectContent>
                  </Select>
                ) : <Badge variant="secondary">{ROLE_LABELS[m.role as AppRole]}</Badge>}
                {canManage && <Button variant="ghost" size="icon" aria-label={`Retirer ${m.email}`} onClick={() => run({ action: "remove", memberId: m.id }, "Membre retiré")}><Trash2 className="h-4 w-4" /></Button>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
