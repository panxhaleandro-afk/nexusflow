import { useState } from "react";
import { format } from "date-fns";
import { Plus, Paperclip, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { userStoragePath } from "@/lib/storagePath";
import { useAuth } from "@/contexts/AuthContext";
import { useCreateExpense } from "@/hooks/useExpenses";
import { useToast } from "@/hooks/use-toast";

export default function QuickRebillableExpenseForm({ clientId }: { clientId: string }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const createExpense = useCreateExpense();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [vatRate, setVatRate] = useState("21");
  const [markup, setMarkup] = useState("");
  const [date, setDate] = useState(format(new Date(), "yyyy-MM-dd"));
  const [files, setFiles] = useState<File[]>([]);

  const reset = () => {
    setDescription(""); setAmount(""); setVatRate("21"); setMarkup("");
    setDate(format(new Date(), "yyyy-MM-dd")); setFiles([]); setOpen(false);
  };

  const submit = async () => {
    const amt = Number(amount);
    if (!description.trim() || !amt || amt <= 0) {
      toast({ title: "Description et montant requis", variant: "destructive" });
      return;
    }
    try {
      setBusy(true);
      let document_path: string | undefined;
      let document_name: string | undefined;
      // Upload each justification document; first one is linked to the expense,
      // extra ones are stored under the same prefix.
      const stamp = Date.now();
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        const path = userStoragePath(user!.id, `${stamp}-${i}-${f.name}`);
        const { error } = await supabase.storage.from("expense-documents").upload(path, f);
        if (error) throw error;
        if (i === 0) { document_path = path; document_name = f.name; }
      }
      if (files.length > 1) document_name = `${files[0].name} (+${files.length - 1})`;
      await createExpense.mutateAsync({
        category: "divers",
        description: description.trim(),
        amount: amt,
        vat_amount: parseFloat((amt * Number(vatRate || 0) / 100).toFixed(2)),
        expense_date: date,
        client_id: clientId,
        rebillable: true,
        markup_percent: markup ? Number(markup) : 0,
        document_path,
        document_name,
      });
      toast({ title: "Frais ajouté à la facture" });
      reset();
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <Button type="button" variant="outline" size="sm" className="gap-2 w-full" onClick={() => setOpen(true)}>
        <Plus className="h-4 w-4" /> Ajouter un frais refacturé
      </Button>
    );
  }

  return (
    <div className="border rounded-md p-3 space-y-2 bg-muted/30">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium">Nouveau frais refacturé</p>
        <Button type="button" variant="ghost" size="icon" className="h-6 w-6" onClick={reset}><X className="h-4 w-4" /></Button>
      </div>
      <Input placeholder="Description (ex. frais de dépôt BNB)" value={description} onChange={(e) => setDescription(e.target.value)} />
      <div className="grid grid-cols-4 gap-2">
        <div className="col-span-1 space-y-1"><Label className="text-xs">Montant HT €</Label><Input type="number" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">TVA %</Label><Input type="number" value={vatRate} onChange={(e) => setVatRate(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">Majoration %</Label><Input type="number" value={markup} onChange={(e) => setMarkup(e.target.value)} /></div>
        <div className="space-y-1"><Label className="text-xs">Date</Label><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} /></div>
      </div>
      <div className="space-y-1">
        <Label className="text-xs flex items-center gap-1"><Paperclip className="h-3 w-3" /> Pièces justificatives</Label>
        <Input type="file" multiple accept=".pdf,image/*" onChange={(e) => setFiles(Array.from(e.target.files || []))} />
        {files.length > 0 && <p className="text-xs text-muted-foreground">{files.map((f) => f.name).join(", ")}</p>}
      </div>
      <Button type="button" size="sm" onClick={submit} disabled={busy} className="w-full">
        {busy ? "Enregistrement…" : "Ajouter"}
      </Button>
    </div>
  );
}
