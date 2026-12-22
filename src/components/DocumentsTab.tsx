import { useState } from "react";
import { useDocuments, useCreateDocument, useDeleteDocument } from "@/hooks/useDocuments";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { userStoragePath } from "@/lib/storagePath";
import { Upload, FileText, Trash2, Download, Filter } from "lucide-react";

const docTypes = [
  { value: "assessment", label: "Assessment" },
  { value: "return", label: "Tax Return" },
  { value: "proof_of_submission", label: "Proof of Submission" },
  { value: "id_document", label: "ID Document" },
  { value: "contract", label: "Contract" },
  { value: "email_export", label: "Email Export" },
  { value: "other", label: "Other" },
];

export default function DocumentsTab({ clientId }: { clientId: string }) {
  const { data: documents = [], isLoading } = useDocuments(clientId);
  const createDocument = useCreateDocument();
  const deleteDocument = useDeleteDocument();
  const { user } = useAuth();
  const { toast } = useToast();
  const [uploading, setUploading] = useState(false);
  const [filterType, setFilterType] = useState<string>("all");
  const [uploadDocType, setUploadDocType] = useState("other");

  const handleUpload = async (files: FileList | null) => {
    if (!files || !user) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        const path = userStoragePath(user.id, clientId, `${Date.now()}_${file.name}`);
        const { error: uploadError } = await supabase.storage
          .from("client-documents")
          .upload(path, file, { upsert: true });
        if (uploadError) throw uploadError;

        await createDocument.mutateAsync({
          client_id: clientId,
          file_path: path,
          file_name: file.name,
          document_type: uploadDocType,
        });
      }
      toast({ title: `${files.length} document${files.length > 1 ? "s" : ""} uploaded` });
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (filePath: string) => {
    const { data, error } = await supabase.storage
      .from("client-documents")
      .createSignedUrl(filePath, 60);
    if (error || !data?.signedUrl) {
      toast({ title: "Could not generate download link", variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const handleDelete = async (doc: any) => {
    try {
      await deleteDocument.mutateAsync({ id: doc.id, client_id: clientId, file_path: doc.file_path });
      toast({ title: "Document deleted" });
    } catch {
      toast({ title: "Error deleting document", variant: "destructive" });
    }
  };

  const filtered = filterType === "all" ? documents : documents.filter((d: any) => d.document_type === filterType);

  if (isLoading) return <div className="py-8 text-center text-muted-foreground">Loading…</div>;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger className="w-44 h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {docTypes.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          <Select value={uploadDocType} onValueChange={setUploadDocType}>
            <SelectTrigger className="w-40 h-8 text-xs"><SelectValue /></SelectTrigger>
            <SelectContent>
              {docTypes.map((t) => (
                <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            size="sm"
            className="gap-1.5"
            disabled={uploading}
            onClick={() => {
              const input = document.createElement("input");
              input.type = "file";
              input.multiple = true;
              input.onchange = (e) => handleUpload((e.target as HTMLInputElement).files);
              input.click();
            }}
          >
            <Upload className="h-3.5 w-3.5" /> {uploading ? "Uploading…" : "Upload"}
          </Button>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="text-center py-8 text-muted-foreground">No documents yet.</p>
      ) : (
        <div className="space-y-2">
          {filtered.map((doc: any) => (
            <Card key={doc.id}>
              <CardContent className="flex items-center gap-4 p-3">
                <FileText className="h-5 w-5 text-muted-foreground shrink-0" />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{doc.file_name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <Badge variant="outline" className="text-[10px]">
                      {docTypes.find((t) => t.value === doc.document_type)?.label || doc.document_type}
                    </Badge>
                    <span className="text-xs text-muted-foreground">{new Date(doc.created_at).toLocaleDateString()}</span>
                  </div>
                </div>
                <Button variant="ghost" size="icon" className="shrink-0" onClick={() => handleDownload(doc.file_path)}>
                  <Download className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(doc)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
