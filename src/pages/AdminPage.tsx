import { ROLE_LABELS, type AppRole } from "@/lib/roles";
import { useAdminUsers, useAssignRole } from "@/hooks/useAdminUsers";
import { useUserRole } from "@/hooks/useUserRole";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { Shield, Wrench } from "lucide-react";
import { Switch } from "@/components/ui/switch";
import { Label } from "@/components/ui/label";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import PeppolRecheckSettings from "@/components/PeppolRecheckSettings";
import TestDataPanel from "@/components/TestDataPanel";

function MaintenanceToggle() {
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    supabase
      .from("app_settings")
      .select("value")
      .eq("key", "maintenance_mode")
      .maybeSingle()
      .then(({ data }) => {
        setActive(data?.value === "true");
        setLoading(false);
      });
  }, []);

  const toggle = async (checked: boolean) => {
    setActive(checked);
    const { error } = await supabase
      .from("app_settings")
      .update({ value: checked ? "true" : "false" })
      .eq("key", "maintenance_mode");
    if (error) {
      setActive(!checked);
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
    } else {
      toast({ title: checked ? "Mode maintenance activé" : "Mode maintenance désactivé" });
    }
  };

  if (loading) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Wrench className="h-4 w-4" />
          Mode maintenance
        </CardTitle>
        <CardDescription>
          Affiche un bandeau d'avertissement sur toutes les pages pour les utilisateurs
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-3">
          <Switch id="maintenance" checked={active} onCheckedChange={toggle} />
          <Label htmlFor="maintenance" className="cursor-pointer">
            {active ? "Maintenance activée" : "Maintenance désactivée"}
          </Label>
        </div>
      </CardContent>
    </Card>
  );
}

export default function AdminPage() {
  const { data: role } = useUserRole();
  const { data: users = [], isLoading } = useAdminUsers();
  const assignRole = useAssignRole();
  const { toast } = useToast();

  if (role !== "admin") {
    return (
      <div className="flex items-center justify-center py-20">
        <p className="text-muted-foreground">Accès refusé. Rôle administrateur requis.</p>
      </div>
    );
  }

  const handleRoleChange = async (userId: string, newRole: string) => {
    try {
      await assignRole.mutateAsync({ userId, role: newRole });
      toast({ title: "Rôle mis à jour" });
    } catch (err: any) {
      toast({ title: "Échec de la mise à jour", description: err.message, variant: "destructive" });
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight flex items-center gap-2">
          <Shield className="h-6 w-6" />
          Administration
        </h1>
        <p className="text-sm text-muted-foreground">Gestion des utilisateurs et paramètres système</p>
      </div>

      <MaintenanceToggle />
      <PeppolRecheckSettings />
      <TestDataPanel />

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Gestion des utilisateurs</CardTitle>
          <CardDescription>Attribuez des rôles pour contrôler les niveaux d'accès</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Email</TableHead>
                  <TableHead>Inscription</TableHead>
                  <TableHead>Rôle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map((u: any) => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.email}</TableCell>
                    <TableCell className="text-muted-foreground text-sm">
                      {new Date(u.created_at).toLocaleDateString("fr-BE")}
                    </TableCell>
                    <TableCell>
                      <Select value={u.role} onValueChange={(v) => handleRoleChange(u.id, v)}>
                        <SelectTrigger className="w-40">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {(Object.keys(ROLE_LABELS) as AppRole[]).map((r) => (
                            <SelectItem key={r} value={r}>
                              <Badge variant={r === "admin" ? "default" : "secondary"} className="font-normal">{ROLE_LABELS[r]}</Badge>
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}