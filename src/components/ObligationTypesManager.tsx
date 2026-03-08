import { useState } from "react";
import { useObligationTypes } from "@/hooks/useObligationTypes";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { useQueryClient } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Label } from "@/components/ui/label";
import { Plus, Pencil, Trash2, Lock } from "lucide-react";
import { toast } from "@/hooks/use-toast";
import type { Tables } from "@/integrations/supabase/types";

type ObligationType = Tables<"obligation_types">;

const CATEGORIES = [
  { value: "vat_return", label: "Déclaration TVA" },
  { value: "income_tax", label: "Impôt des personnes physiques" },
  { value: "corporate_tax", label: "Impôt des sociétés" },
  { value: "annual_accounts", label: "Comptes annuels" },
  { value: "payroll", label: "Administration des salaires" },
  { value: "social_contributions", label: "Cotisations sociales" },
  { value: "advance_payment", label: "Versements anticipés" },
  { value: "other", label: "Autre" },
] as const;

const FREQUENCIES = [
  { value: "monthly", label: "Mensuel" },
  { value: "quarterly", label: "Trimestriel" },
  { value: "yearly", label: "Annuel" },
  { value: "one_time", label: "Unique" },
];

const APPLIES_TO = [
  { value: "both", label: "Tous" },
  { value: "business", label: "Entreprises" },
  { value: "individual", label: "Personnes physiques" },
];

const categoryLabel = (val: string) =>
  CATEGORIES.find((c) => c.value === val)?.label ?? val;

const emptyForm = {
  name: "",
  description: "",
  category: "other" as string,
  frequency: "yearly",
  due_day_offset: 0,
  applies_to: "both",
};

export function ObligationTypesManager() {
  const { user } = useAuth();
  const { data: types = [], isLoading } = useObligationTypes();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ObligationType | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setOpen(true);
  };

  const openEdit = (t: ObligationType) => {
    if (t.is_system) return;
    setEditing(t);
    setForm({
      name: t.name,
      description: t.description ?? "",
      category: t.category,
      frequency: t.frequency,
      due_day_offset: t.due_day_offset,
      applies_to: t.applies_to,
    });
    setOpen(true);
  };

  const handleSave = async () => {
    if (!form.name.trim()) {
      toast({ title: "Le nom est requis", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      if (editing) {
        const { error } = await supabase
          .from("obligation_types")
          .update({
            name: form.name.trim(),
            description: form.description.trim() || null,
            category: form.category as any,
            frequency: form.frequency,
            due_day_offset: form.due_day_offset,
            applies_to: form.applies_to,
          })
          .eq("id", editing.id);
        if (error) throw error;
        toast({ title: "Type d'obligation mis à jour" });
      } else {
        const { error } = await supabase.from("obligation_types").insert({
          name: form.name.trim(),
          description: form.description.trim() || null,
          category: form.category as any,
          frequency: form.frequency,
          due_day_offset: form.due_day_offset,
          applies_to: form.applies_to,
          created_by: user!.id,
        });
        if (error) throw error;
        toast({ title: "Type d'obligation créé" });
      }
      queryClient.invalidateQueries({ queryKey: ["obligation_types"] });
      setOpen(false);
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (t: ObligationType) => {
    if (t.is_system) return;
    if (!confirm(`Supprimer "${t.name}" ?`)) return;
    const { error } = await supabase.from("obligation_types").delete().eq("id", t.id);
    if (error) {
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
      return;
    }
    toast({ title: "Supprimé" });
    queryClient.invalidateQueries({ queryKey: ["obligation_types"] });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row items-start justify-between">
        <div>
          <CardTitle className="text-base">Types d'obligations</CardTitle>
          <CardDescription>Gérez les modèles d'obligations belges pré-configurés et créez les vôtres</CardDescription>
        </div>
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4 mr-1" /> Nouveau
            </Button>
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{editing ? "Modifier" : "Créer"} un type d'obligation</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <Label>Nom *</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ex: Listing TVA annuel" />
              </div>
              <div className="space-y-1.5">
                <Label>Description</Label>
                <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>Catégorie</Label>
                  <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {CATEGORIES.map((c) => (
                        <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Fréquence</Label>
                  <Select value={form.frequency} onValueChange={(v) => setForm({ ...form, frequency: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {FREQUENCIES.map((f) => (
                        <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <Label>S'applique à</Label>
                  <Select value={form.applies_to} onValueChange={(v) => setForm({ ...form, applies_to: v })}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {APPLIES_TO.map((a) => (
                        <SelectItem key={a.value} value={a.value}>{a.label}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Offset jours (échéance)</Label>
                  <Input type="number" value={form.due_day_offset} onChange={(e) => setForm({ ...form, due_day_offset: Number(e.target.value) })} />
                </div>
              </div>
              <Button className="w-full" onClick={handleSave} disabled={saving}>
                {saving ? "Enregistrement…" : editing ? "Mettre à jour" : "Créer"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          </div>
        ) : (
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nom</TableHead>
                  <TableHead>Catégorie</TableHead>
                  <TableHead>Fréquence</TableHead>
                  <TableHead>S'applique à</TableHead>
                  <TableHead className="w-[80px]" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {types.map((t) => (
                  <TableRow key={t.id}>
                    <TableCell className="font-medium">
                      <div className="flex items-center gap-2">
                        {t.name}
                        {t.is_system && (
                          <Badge variant="secondary" className="text-xs gap-1">
                            <Lock className="h-3 w-3" /> Système
                          </Badge>
                        )}
                      </div>
                      {t.description && <p className="text-xs text-muted-foreground mt-0.5">{t.description}</p>}
                    </TableCell>
                    <TableCell>{categoryLabel(t.category)}</TableCell>
                    <TableCell className="capitalize">
                      {FREQUENCIES.find((f) => f.value === t.frequency)?.label ?? t.frequency}
                    </TableCell>
                    <TableCell>
                      {APPLIES_TO.find((a) => a.value === t.applies_to)?.label ?? t.applies_to}
                    </TableCell>
                    <TableCell>
                      {!t.is_system && (
                        <div className="flex gap-1">
                          <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}>
                            <Pencil className="h-3.5 w-3.5" />
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDelete(t)}>
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
                {types.length === 0 && (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-muted-foreground py-8">
                      Aucun type d'obligation trouvé
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
