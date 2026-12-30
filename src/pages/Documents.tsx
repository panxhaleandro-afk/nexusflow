import { useRef, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload, FileText, Loader2, Check, Inbox, Sparkles, Trash2, Pencil } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClients } from "@/hooks/useClients";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { matchClient } from "@/lib/documentMatch";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";

function EditDocButton({ doc, clients }: { doc: Doc; clients: any[] }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const [openD, setOpenD] = useState(false);
  const [name, setName] = useState(doc.file_name);
  const [clientId, setClientId] = useState(doc.client_id ?? "");
  const [docType, setDocType] = useState(doc.document_type || "autre");
  const [deadlineId, setDeadlineId] = useState(doc.deadline_id ?? "none");
  const { data: deadlines = [] } = useQuery({
    queryKey: ["document_edit_deadlines", clientId],
    enabled: openD && !!clientId,
    queryFn: async () => {
      const { data, error } = await supabase.from("deadlines").select("id,title,due_date").eq("client_id", clientId).order("due_date");
      if (error) throw error;
      return data ?? [];
    },
  });
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("documents").update({ file_name: name.trim(), client_id: clientId || null, document_type: docType, deadline_id: clientId && deadlineId !== "none" ? deadlineId : null }).eq("id", doc.id).select("id").single();
      if (error) throw error;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recent_documents"] });
      qc.invalidateQueries({ queryKey: ["documents"] });
      qc.invalidateQueries({ queryKey: ["deadline_documents"] });
      toast({ title: "Document modifié" });
      setOpenD(false);
    },
    onError: (e: any) => toast({ title: "Modification impossible", description: e.message, variant: "destructive" }),
  });
  return (
    <Dialog open={openD} onOpenChange={(o) => { setOpenD(o); if (o) { setName(doc.file_name); setClientId(doc.client_id ?? ""); setDocType(doc.document_type || "autre"); setDeadlineId(doc.deadline_id ?? "none"); } }}>
      <DialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Modifier le document" title="Modifier le document" className="h-8 w-8 shrink-0 text-muted-foreground" onClick={(e) => e.stopPropagation()}>
          <Pencil className="h-4 w-4" />
        </Button>
      </DialogTrigger>
      <DialogContent onClick={(e) => e.stopPropagation()}>
        <DialogHeader><DialogTitle>Modifier le document</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1"><Label htmlFor={`n-${doc.id}`}>Nom</Label><Input id={`n-${doc.id}`} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div className="space-y-1"><Label>Client</Label>
            <Select value={clientId || "none"} onValueChange={(v) => { setClientId(v === "none" ? "" : v); setDeadlineId("none"); }}>
              <SelectTrigger><SelectValue placeholder="Choisir un client" /></SelectTrigger>
              <SelectContent><SelectItem value="none">Sans client</SelectItem>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Échéance</Label>
            <Select value={deadlineId} onValueChange={setDeadlineId} disabled={!clientId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="none">Sans échéance</SelectItem>{deadlines.map((d) => <SelectItem key={d.id} value={d.id}>{d.title} ({d.due_date})</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label>Type</Label>
            <Select value={docType} onValueChange={setDocType}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(DOC_TYPE_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpenD(false)}>Annuler</Button>
          <Button disabled={save.isPending || !name.trim()} onClick={() => save.mutate()}>Enregistrer</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDocButton({ doc }: { doc: Doc }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const del = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.from("documents").delete().eq("id", doc.id).select("id");
      if (error) throw error;
      if (!data.length) throw new Error("Seul l'auteur peut supprimer ce document");
      await supabase.storage.from("client-documents").remove([doc.file_path]);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recent_documents"] });
      qc.invalidateQueries({ queryKey: ["documents"] });
      toast({ title: "Document supprimé", description: doc.file_name });
    },
    onError: (e: any) => toast({ title: "Suppression impossible", description: e.message, variant: "destructive" }),
  });
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Supprimer le document" className="h-8 w-8 shrink-0 text-muted-foreground hover:text-destructive" disabled={del.isPending} onClick={(e) => e.stopPropagation()}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent onClick={(e) => e.stopPropagation()}>
        <AlertDialogHeader>
          <AlertDialogTitle>Supprimer ce document ?</AlertDialogTitle>
          <AlertDialogDescription>« {doc.file_name} » sera définitivement supprimé.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Annuler</AlertDialogCancel>
          <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90" onClick={() => del.mutate()}>Supprimer</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export const DOC_TYPE_LABELS: Record<string, string> = {
  declaration_tva: "Déclaration TVA", versement_anticipe: "Versement anticipé", liasse_fiscale: "Liasse fiscale",
  pv_ago: "PV d'AGO", comptes_annuels: "Comptes annuels", kyc_identite: "Pièce d'identité (KYC)",
  facture: "Facture", contrat: "Contrat", autre: "Autre",
};

type Doc = { id: string; client_id: string | null; deadline_id: string | null; file_name: string; file_path: string; document_type: string; status: string; ai_suggestion: any; created_at: string; clients?: { company_name: string } | null };

function InboxItem({ doc, clients }: { doc: Doc; clients: any[] }) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const sug = doc.ai_suggestion ?? {};
  const [clientId, setClientId] = useState<string>(doc.client_id ?? sug.matched_client_id ?? "");
  const [docType, setDocType] = useState<string>(doc.document_type || "autre");
  const [deadlineId, setDeadlineId] = useState<string>(doc.deadline_id ?? "none");

  const { data: deadlines = [] } = useQuery({
    queryKey: ["open_deadlines_for_client", clientId],
    queryFn: async () => {
      const { data, error } = await supabase.from("deadlines").select("id,title,due_date,status").eq("client_id", clientId).neq("status", "filed").order("due_date").limit(30);
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!clientId,
  });

  const file = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("documents").update({ client_id: clientId, document_type: docType, deadline_id: deadlineId === "none" ? null : deadlineId, status: "filed" }).eq("id", doc.id);
      if (error) throw error;
      if (deadlineId !== "none") {
        const d = deadlines.find((x) => x.id === deadlineId);
        if (d && (d.status === "pending" || d.status === "in_progress")) await supabase.from("deadlines").update({ status: "documents_received" }).eq("id", deadlineId);
      }
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["recent_documents"] });
      qc.invalidateQueries({ queryKey: ["deadlines"] });
      toast({ title: "Document classé", description: clients.find((c) => c.id === clientId)?.company_name });
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  const analyzing = !doc.ai_suggestion;
  return (
    <div className="rounded-lg border p-3 space-y-2">
      <div className="flex items-center gap-2">
        <FileText className="h-4 w-4 text-primary" />
        <span className="font-medium text-sm truncate flex-1">{doc.file_name}</span>
        {analyzing ? <span className="flex items-center gap-1 text-xs text-muted-foreground"><Loader2 className="h-3 w-3 animate-spin" /> Lecture…</span>
          : <Badge variant="secondary" className="gap-1 text-xs"><Sparkles className="h-3 w-3" />{sug.summary || "Analysé"}</Badge>}
        <EditDocButton doc={doc} clients={clients} />
      </div>
      {!analyzing && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">{sug.matched_client_id ? "Ajouter à" : "Aucun client reconnu —"}</span>
          <Select value={clientId} onValueChange={(v) => { setClientId(v); setDeadlineId("none"); }}>
            <SelectTrigger className="h-8 w-56 text-xs"><SelectValue placeholder="Choisir un client" /></SelectTrigger>
            <SelectContent>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
          </Select>
          <Select value={docType} onValueChange={setDocType}>
            <SelectTrigger className="h-8 w-44 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>{Object.entries(DOC_TYPE_LABELS).map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
          </Select>
          {clientId && (
            <Select value={deadlineId} onValueChange={setDeadlineId}>
              <SelectTrigger className="h-8 w-56 text-xs"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sans échéance</SelectItem>
                {deadlines.map((d) => <SelectItem key={d.id} value={d.id}>{d.title} ({d.due_date})</SelectItem>)}
              </SelectContent>
            </Select>
          )}
          <Button size="sm" className="h-8 gap-1" disabled={!clientId || file.isPending} onClick={() => file.mutate()}>
            <Check className="h-3.5 w-3.5" /> Valider
          </Button>
          <DeleteDocButton doc={doc} />
        </div>
      )}
    </div>
  );
}

export default function Documents() {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: clients = [] } = useClients();
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);
  const [busy, setBusy] = useState(false);
  const [filterClient, setFilterClient] = useState("all");

  const { data: docs = [], isLoading, error } = useQuery({
    queryKey: ["recent_documents", user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from("documents").select("id,client_id,deadline_id,file_name,file_path,document_type,status,ai_suggestion,created_at,clients(company_name)").order("created_at", { ascending: false }).limit(80);
      if (error) throw error;
      return (data ?? []) as unknown as Doc[];
    },
    enabled: !!user,
  });

  const inbox = docs.filter((d) => d.status === "unassigned");
  const recent = docs.filter((d) => d.status !== "unassigned" && (filterClient === "all" || d.client_id === filterClient)).slice(0, 30);

  const upload = async (files: FileList) => {
    if (!user) return;
    setBusy(true);
    for (const f of Array.from(files)) {
      try {
        const path = `${user.id}/inbox/${Date.now()}-${f.name.replace(/[^\w.-]/g, "_")}`;
        const { error: upErr } = await supabase.storage.from("client-documents").upload(path, f);
        if (upErr) throw upErr;
        const { data: row, error } = await supabase.from("documents").insert({ created_by: user.id, file_path: path, file_name: f.name, document_type: "autre", status: "unassigned", client_id: null }).select("id").single();
        if (error) throw error;
        qc.invalidateQueries({ queryKey: ["recent_documents"] });
        // read in background
        supabase.functions.invoke("classify-document", { body: { path, fileName: f.name } }).then(async ({ data, error: fnErr }) => {
          const sug = fnErr || !data || data.error ? { summary: "Lecture impossible — classez manuellement" } : data;
          const m = matchClient(clients as any, sug);
          await supabase.from("documents").update({ ai_suggestion: { ...sug, matched_client_id: m?.id ?? null }, document_type: sug.document_type || "autre" }).eq("id", row.id);
          qc.invalidateQueries({ queryKey: ["recent_documents"] });
        });
      } catch (e: any) {
        toast({ title: `Échec : ${f.name}`, description: e.message, variant: "destructive" });
      }
    }
    setBusy(false);
  };

  const open = async (path: string) => {
    const { data } = await supabase.storage.from("client-documents").createSignedUrl(path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Documents</h1>
        <p className="text-sm text-muted-foreground">Déposez vos documents : ils sont lus et un client vous est proposé.</p>
      </div>

      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}
        onClick={() => inputRef.current?.click()}
        className={cn("flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed p-10 text-center transition-colors", drag ? "border-primary bg-primary/5" : "hover:bg-muted/50")}
      >
        {busy ? <Loader2 className="h-8 w-8 animate-spin text-primary" /> : <Upload className="h-8 w-8 text-muted-foreground" />}
        <p className="font-medium">Glissez vos fichiers ici ou cliquez pour choisir</p>
        <p className="text-xs text-muted-foreground">PDF, XML Intervat, images — plusieurs fichiers à la fois</p>
        <input ref={inputRef} type="file" multiple accept=".pdf,.xml,image/*" className="hidden" onChange={(e) => e.target.files && upload(e.target.files)} />
      </div>

      {inbox.length > 0 && (
        <Card>
          <CardHeader className="pb-3"><CardTitle className="flex items-center gap-2 text-base"><Inbox className="h-4 w-4" /> À classer ({inbox.length})</CardTitle></CardHeader>
          <CardContent className="space-y-2">{inbox.map((d) => <InboxItem key={[d.id, d.client_id, d.deadline_id, d.document_type, !!d.ai_suggestion].join(":")} doc={d} clients={clients} />)}</CardContent>
        </Card>
      )}

      <Card>
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <CardTitle className="text-base">Documents récents</CardTitle>
          <Select value={filterClient} onValueChange={setFilterClient}>
            <SelectTrigger className="h-8 w-56 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Tous les clients</SelectItem>
              {clients.map((c: any) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}
            </SelectContent>
          </Select>
        </CardHeader>
        <CardContent>
          {isLoading ? <Loader2 className="mx-auto h-6 w-6 animate-spin" /> : error ? <p className="text-sm text-destructive">Erreur de chargement.</p> : recent.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Aucun document.</p>
          ) : (
            <div className="divide-y">
              {recent.map((d) => (
                <div key={d.id} className="flex items-center gap-2">
                <button onClick={() => open(d.file_path)} className="flex flex-1 min-w-0 items-center gap-3 py-2 text-left text-sm hover:bg-muted/50">
                  <FileText className="h-4 w-4 text-primary shrink-0" />
                  <span className="flex-1 truncate">{d.file_name}</span>
                  <Badge variant="outline" className="text-xs">{DOC_TYPE_LABELS[d.document_type] ?? d.document_type}</Badge>
                  <span className="w-48 truncate text-xs text-muted-foreground">{d.clients?.company_name}</span>
                  <span className="w-24 text-xs text-muted-foreground">{format(new Date(d.created_at), "dd/MM/yyyy")}</span>
                </button>
                <EditDocButton doc={d} clients={clients as any[]} />
                <DeleteDocButton doc={d} />
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
