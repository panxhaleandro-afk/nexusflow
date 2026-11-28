import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Upload, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface Props {
  deadlineId: string;
  clientId?: string | null;
  locked?: boolean;
  onUploaded?: () => void;
}

/** Inline drop zone + list of documents attached to a deadline. */
export default function DeadlineDocuments({ deadlineId, clientId, locked, onUploaded }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);

  const { data: docs = [] } = useQuery({
    queryKey: ["deadline_documents", deadlineId],
    queryFn: async () => {
      const { data, error } = await supabase.from("documents").select("id,file_name,file_path,document_type,created_at").eq("deadline_id", deadlineId).order("created_at", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: !!user,
  });

  const upload = async (files: FileList | File[]) => {
    if (!user) return;
    if (!clientId) { toast({ title: "Client requis", description: "Liez d'abord l'échéance à un client.", variant: "destructive" }); return; }
    setBusy(true);
    try {
      for (const file of Array.from(files)) {
        const path = `${user.id}/${clientId}/deadlines/${deadlineId}/${Date.now()}-${file.name.replace(/[^\w.-]/g, "_")}`;
        const { error: upErr } = await supabase.storage.from("client-documents").upload(path, file);
        if (upErr) throw upErr;
        const { error } = await supabase.from("documents").insert({ client_id: clientId, deadline_id: deadlineId, created_by: user.id, file_path: path, file_name: file.name, document_type: "autre", status: "filed" });
        if (error) throw error;
      }
      qc.invalidateQueries({ queryKey: ["deadline_documents", deadlineId] });
      qc.invalidateQueries({ queryKey: ["recent_documents"] });
      toast({ title: "Document ajouté" });
      onUploaded?.();
    } catch (e: any) {
      toast({ title: "Échec du téléversement", description: e.message, variant: "destructive" });
    } finally { setBusy(false); }
  };

  const open = async (path: string) => {
    const { data } = await supabase.storage.from("client-documents").createSignedUrl(path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank");
  };

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Documents</p>
      {!locked && (
        <div
          onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}
          className={cn("flex items-center justify-between gap-2 rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground", drag && "border-primary bg-primary/5")}
        >
          <span>Glissez un document ici</span>
          <Button size="sm" variant="outline" className="h-7 gap-1 text-xs" disabled={busy} onClick={() => inputRef.current?.click()}>
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Upload className="h-3 w-3" />} Ajouter
          </Button>
          <input ref={inputRef} type="file" multiple className="hidden" onChange={(e) => e.target.files && upload(e.target.files)} />
        </div>
      )}
      {docs.map((d) => (
        <button key={d.id} onClick={() => open(d.file_path)} className="flex w-full items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-muted">
          <FileText className="h-3.5 w-3.5 text-primary" /> <span className="truncate">{d.file_name}</span>
        </button>
      ))}
    </div>
  );
}
