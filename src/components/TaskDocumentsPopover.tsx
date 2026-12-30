import { useState, useRef } from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Paperclip, Upload, Trash2, Download, FileText } from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { userStoragePath } from "@/lib/storagePath";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";

const DOC_TYPES = [
  { value: "liasse_fiscale", label: "Liasse fiscale" },
  { value: "pv_ago", label: "PV d'AGO" },
  { value: "comptes_annuels", label: "Comptes annuels" },
  { value: "declaration_tva", label: "Déclaration TVA" },
  { value: "facture", label: "Facture" },
  { value: "contrat", label: "Contrat" },
  { value: "autre", label: "Autre" },
];

interface Props {
  taskId: string;
  clientId?: string;
  deadlineId?: string;
}

export default function TaskDocumentsPopover({ taskId, clientId, deadlineId }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [docType, setDocType] = useState("autre");
  const [uploading, setUploading] = useState(false);

  const { data: docs = [] } = useQuery({
    queryKey: ["task_documents", taskId],
    queryFn: async () => {
      const { data, error } = await (supabase as any)
        .from("documents")
        .select("*")
        .eq("task_id", taskId)
        .order("created_at", { ascending: false });
      if (error) throw error;
      return (data || []) as any[];
    },
    enabled: !!user && !!taskId,
  });

  const handleUpload = async (file: File) => {
    if (!user) return;
    if (!clientId) {
      toast({ title: "Client requis", description: "Cette tâche n'est liée à aucun client.", variant: "destructive" });
      return;
    }
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = userStoragePath(user.id, clientId, "tasks", taskId, `${Date.now()}.${ext}`);
      const { error: upErr } = await supabase.storage.from("client-documents").upload(path, file);
      if (upErr) throw upErr;
      const { error: insErr } = await supabase.from("documents").insert({
        client_id: clientId,
        deadline_id: deadlineId,
        task_id: taskId,
        file_path: path,
        file_name: file.name,
        document_type: docType,
        created_by: user.id,
      } as any);
      if (insErr) throw insErr;
      qc.invalidateQueries({ queryKey: ["task_documents", taskId] });
      qc.invalidateQueries({ queryKey: ["task_doc_counts"] });
      toast({ title: "Document ajouté" });
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDownload = async (doc: any) => {
    const { data, error } = await supabase.storage.from("client-documents").createSignedUrl(doc.file_path, 60);
    if (error) {
      toast({ title: "Erreur", description: error.message, variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const handleDelete = async (doc: any) => {
    try {
      const { data, error } = await supabase.from("documents").delete().eq("id", doc.id).select("id");
      if (error) throw error;
      if (!data.length) throw new Error("Seul l'auteur peut supprimer ce document");
      await supabase.storage.from("client-documents").remove([doc.file_path]);
      qc.invalidateQueries({ queryKey: ["task_documents", taskId] });
      qc.invalidateQueries({ queryKey: ["task_doc_counts"] });
    } catch (e: any) {
      toast({ title: "Erreur", description: e.message, variant: "destructive" });
    }
  };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="h-6 w-6 text-muted-foreground hover:text-primary relative"
          title="Documents"
        >
          <Paperclip className="h-3 w-3" />
          {docs.length > 0 && (
            <Badge
              variant="secondary"
              className="absolute -top-1 -right-1 h-3.5 min-w-3.5 px-1 text-[9px] leading-none flex items-center justify-center"
            >
              {docs.length}
            </Badge>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-96 p-3" align="end">
        <div className="space-y-3">
          <div className="text-sm font-medium">Documents de la tâche</div>

          <div className="space-y-2 border-b pb-3">
            <Label className="text-xs">Type de document</Label>
            <Select value={docType} onValueChange={setDocType}>
              <SelectTrigger className="h-8">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {DOC_TYPES.map((t) => (
                  <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <input
              ref={fileInputRef}
              type="file"
              className="hidden"
              onChange={(e) => e.target.files?.[0] && handleUpload(e.target.files[0])}
            />
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploading || !clientId}
            >
              <Upload className="h-3 w-3 mr-2" />
              {uploading ? "Envoi…" : "Téléverser un fichier"}
            </Button>
            {!clientId && (
              <p className="text-[10px] text-muted-foreground">
                Tâche non liée à un client — impossible d'ajouter des documents.
              </p>
            )}
          </div>

          <div className="space-y-1 max-h-64 overflow-y-auto">
            {docs.length === 0 ? (
              <p className="text-xs text-muted-foreground py-2 text-center">Aucun document</p>
            ) : (
              docs.map((d) => (
                <div key={d.id} className="flex items-center gap-2 group p-1 rounded hover:bg-muted">
                  <FileText className="h-3 w-3 text-muted-foreground shrink-0" />
                  <div className="flex-1 min-w-0">
                    <div className="text-xs truncate" title={d.file_name}>{d.file_name}</div>
                    <div className="text-[10px] text-muted-foreground">
                      {DOC_TYPES.find((t) => t.value === d.document_type)?.label || d.document_type}
                    </div>
                  </div>
                  <Button variant="ghost" size="icon" className="h-6 w-6" onClick={() => handleDownload(d)}>
                    <Download className="h-3 w-3" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6 text-muted-foreground hover:text-destructive"
                    onClick={() => handleDelete(d)}
                  >
                    <Trash2 className="h-3 w-3" />
                  </Button>
                </div>
              ))
            )}
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
