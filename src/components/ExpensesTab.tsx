import { useState } from "react";
import { useExpenses, useCreateExpense, useDeleteExpense } from "@/hooks/useExpenses";
import { useClients } from "@/hooks/useClients";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader,
  AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";
import { Plus, Trash2, Upload, Lock } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { userStoragePath } from "@/lib/storagePath";

const EXPENSE_CATEGORIES = [
  { value: "loyer", label: "Loyer" },
  { value: "fournitures", label: "Fournitures" },
  { value: "logiciels", label: "Logiciels" },
  { value: "transport", label: "Transport" },
  { value: "honoraires", label: "Honoraires" },
  { value: "telecom", label: "Télécommunications" },
  { value: "assurances", label: "Assurances" },
  { value: "salaires", label: "Salaires & charges" },
  { value: "marketing", label: "Marketing" },
  { value: "divers", label: "Divers" },
];

const categoryLabel = (val: string) => EXPENSE_CATEGORIES.find((c) => c.value === val)?.label || val;

function formatCurrency(amount: number) {
  return `€${amount.toFixed(2)}`;
}

export default function ExpensesTab() {
  const { data: expenses = [], isLoading } = useExpenses();
  const { data: clients = [] } = useClients();
  const { user } = useAuth();
  const createExpense = useCreateExpense();
  const deleteExpense = useDeleteExpense();
  const { toast } = useToast();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({
    category: "divers",
    description: "",
    amount: "",
    vat_amount: "",
    expense_date: format(new Date(), "yyyy-MM-dd"),
    client_id: "",
    rebillable: false,
    markup_percent: "",
  });
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const totalVat = expenses.reduce((s, e) => s + Number(e.vat_amount || 0), 0);

  const handleSubmit = async () => {
    if (!form.amount || Number(form.amount) <= 0) {
      toast({ title: "Montant requis", variant: "destructive" });
      return;
    }

    try {
      setUploading(true);
      let document_path: string | undefined;
      let document_name: string | undefined;

      if (file && user) {
        const filePath = userStoragePath(user.id, `${Date.now()}-${file.name}`);
        const { error: uploadErr } = await supabase.storage
          .from("expense-documents")
          .upload(filePath, file);
        if (uploadErr) throw uploadErr;
        document_path = filePath;
        document_name = file.name;
      }

      await createExpense.mutateAsync({
        category: form.category,
        description: form.description || undefined,
        amount: Number(form.amount),
        vat_amount: form.vat_amount ? Number(form.vat_amount) : undefined,
        expense_date: form.expense_date,
        client_id: form.client_id || undefined,
        rebillable: !!form.client_id && form.rebillable,
        markup_percent: form.markup_percent ? Number(form.markup_percent) : 0,
        document_path,
        document_name,
      });

      toast({ title: "Dépense ajoutée" });
      setDialogOpen(false);
      setForm({ category: "divers", description: "", amount: "", vat_amount: "", expense_date: format(new Date(), "yyyy-MM-dd"), client_id: "", rebillable: false, markup_percent: "" });
      setFile(null);
    } catch (err: any) {
      toast({ title: "Erreur", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteExpense.mutateAsync(id);
      toast({ title: "Dépense supprimée" });
    } catch {
      toast({ title: "Erreur suppression", variant: "destructive" });
    }
  };

  return (
    <div className="space-y-4">
      {/* Premium badge */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Badge variant="secondary" className="gap-1 text-xs">
            <Lock className="h-3 w-3" /> Module Premium
          </Badge>
          <span className="text-xs text-muted-foreground">Inclus dans l'abonnement Full</span>
        </div>
        <Button onClick={() => setDialogOpen(true)} className="gap-2">
          <Plus className="h-4 w-4" /> Ajouter une dépense
        </Button>
      </div>

      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">Total dépenses</p>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(totalExpenses)}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-sm text-muted-foreground">TVA récupérable</p>
            <p className="text-2xl font-bold text-foreground">{formatCurrency(totalVat)}</p>
          </CardContent>
        </Card>
      </div>

      {/* Table */}
      {isLoading ? (
        <div className="flex items-center justify-center py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
        </div>
      ) : expenses.length === 0 ? (
        <Card>
          <CardContent className="py-12 text-center text-muted-foreground">
            Aucune dépense enregistrée. Ajoutez vos charges pour une analyse complète.
          </CardContent>
        </Card>
      ) : (
        <Card>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Catégorie</TableHead>
                <TableHead>Description</TableHead>
                <TableHead className="text-right">Montant</TableHead>
                <TableHead className="text-right">TVA</TableHead>
                <TableHead>Document</TableHead>
                <TableHead className="w-[50px]" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {expenses.map((exp) => (
                <TableRow key={exp.id}>
                  <TableCell>{format(new Date(exp.expense_date), "dd/MM/yyyy")}</TableCell>
                  <TableCell>
                    <Badge variant="outline" className="text-xs">{categoryLabel(exp.category)}</Badge>
                    {(exp as any).rebillable && <Badge variant="secondary" className="text-xs ml-1">{(exp as any).invoiced ? "Refacturé" : "À refacturer"}</Badge>}
                  </TableCell>
                  <TableCell className="max-w-[200px] truncate">{exp.description || "—"}</TableCell>
                  <TableCell className="text-right font-medium">{formatCurrency(Number(exp.amount))}</TableCell>
                  <TableCell className="text-right text-sm text-muted-foreground">
                    {exp.vat_amount ? formatCurrency(Number(exp.vat_amount)) : "—"}
                  </TableCell>
                  <TableCell>
                    {exp.document_name ? (
                      <span className="text-xs text-primary truncate max-w-[100px] block">{exp.document_name}</span>
                    ) : "—"}
                  </TableCell>
                  <TableCell>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button variant="ghost" size="icon" className="text-muted-foreground hover:text-destructive">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Supprimer cette dépense ?</AlertDialogTitle>
                          <AlertDialogDescription>Cette action est irréversible.</AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Annuler</AlertDialogCancel>
                          <AlertDialogAction onClick={() => handleDelete(exp.id)}>Supprimer</AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {/* Add expense dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Ajouter une dépense</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Catégorie</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {EXPENSE_CATEGORIES.map((c) => (
                      <SelectItem key={c.value} value={c.value}>{c.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Date</Label>
                <Input type="date" value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Description</Label>
              <Input placeholder="Ex: Abonnement Microsoft 365" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Montant HTVA (€)</Label>
                <Input type="number" step="0.01" min="0" placeholder="0.00" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>TVA (€)</Label>
                <Input type="number" step="0.01" min="0" placeholder="0.00" value={form.vat_amount} onChange={(e) => setForm({ ...form, vat_amount: e.target.value })} />
              </div>
            </div>

            <div className="space-y-2">
              <Label>Client (optionnel)</Label>
              <Select value={form.client_id} onValueChange={(v) => setForm({ ...form, client_id: v })}>
                <SelectTrigger><SelectValue placeholder="Aucun" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="">Aucun</SelectItem>
                  {clients.map((c: any) => (
                    <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {form.client_id && (
              <div className="grid grid-cols-2 gap-3 items-end">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={form.rebillable} onChange={(e) => setForm({ ...form, rebillable: e.target.checked })} />
                  À refacturer au client
                </label>
                {form.rebillable && (
                  <div className="space-y-1">
                    <Label>Majoration (%)</Label>
                    <Input type="number" min="0" value={form.markup_percent} onChange={(e) => setForm({ ...form, markup_percent: e.target.value })} placeholder="0" />
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label>Document justificatif</Label>
              <div className="flex items-center gap-2">
                <Input
                  type="file"
                  accept=".pdf,.jpg,.jpeg,.png,.xlsx,.csv"
                  onChange={(e) => setFile(e.target.files?.[0] || null)}
                  className="text-sm"
                />
                {file && <Upload className="h-4 w-4 text-muted-foreground" />}
              </div>
            </div>

            <Button onClick={handleSubmit} className="w-full" disabled={uploading || createExpense.isPending}>
              {uploading ? "Upload en cours..." : "Ajouter la dépense"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
