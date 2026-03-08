import { useState, useRef } from "react";
import {
  useContactPersons,
  useCreateContactPerson,
  useUpdateContactPerson,
  useDeleteContactPerson,
} from "@/hooks/useContactPersons";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Mail, Phone, Star, IdCard, Upload, FileText, Image } from "lucide-react";

const roleLabels: Record<string, string> = {
  director: "Director",
  ubo: "UBO",
  finance: "Finance",
  admin: "Admin",
  other: "Other",
};

const roleColors: Record<string, string> = {
  director: "bg-blue-100 text-blue-700",
  ubo: "bg-purple-100 text-purple-700",
  finance: "bg-green-100 text-green-700",
  admin: "bg-orange-100 text-orange-700",
  other: "bg-muted text-muted-foreground",
};

const isImageFile = (name: string) => /\.(jpg|jpeg|png|gif|webp)$/i.test(name);

export default function ContactPersonsTab({ clientId }: { clientId: string }) {
  const { data: contacts = [], isLoading } = useContactPersons(clientId);
  const createContact = useCreateContactPerson();
  const updateContact = useUpdateContactPerson();
  const deleteContact = useDeleteContactPerson();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", role: "other", is_primary: false, notes: "" });
  const [idFile, setIdFile] = useState<File | null>(null);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const uploadFile = async (file: File, contactId: string) => {
    const ext = file.name.split(".").pop();
    const path = `${clientId}/contacts/${contactId}/id-document.${ext}`;
    const { error } = await supabase.storage.from("client-documents").upload(path, file, { upsert: true });
    if (error) throw error;
    return path;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await createContact.mutateAsync({ client_id: clientId, ...form });
      if (idFile && result.id) {
        const path = await uploadFile(idFile, result.id);
        await updateContact.mutateAsync({ id: result.id, client_id: clientId, id_document_path: path });
      }
      toast({ title: "Contact added" });
      setDialogOpen(false);
      setForm({ full_name: "", email: "", phone: "", role: "other", is_primary: false, notes: "" });
      setIdFile(null);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const handleReplaceIdDoc = async (contactId: string, file: File) => {
    setUploadingFor(contactId);
    try {
      const path = await uploadFile(file, contactId);
      await updateContact.mutateAsync({ id: contactId, client_id: clientId, id_document_path: path });
      toast({ title: "ID document updated" });
    } catch (err: any) {
      toast({ title: "Upload failed", description: err.message, variant: "destructive" });
    } finally {
      setUploadingFor(null);
    }
  };

  const handleViewIdDoc = async (path: string) => {
    const { data, error } = await supabase.storage.from("client-documents").createSignedUrl(path, 3600);
    if (error) {
      toast({ title: "Could not load document", variant: "destructive" });
      return;
    }
    window.open(data.signedUrl, "_blank");
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteContact.mutateAsync({ id, client_id: clientId });
      toast({ title: "Contact removed" });
    } catch {
      toast({ title: "Error deleting contact", variant: "destructive" });
    }
  };

  if (isLoading) return <div className="py-8 text-center text-muted-foreground">Loading…</div>;

  return (
    <div className="space-y-4">
      <div className="flex justify-between items-center">
        <h3 className="text-sm font-medium text-muted-foreground">{contacts.length} contact{contacts.length !== 1 ? "s" : ""}</h3>
        <Button size="sm" onClick={() => setDialogOpen(true)} className="gap-1.5">
          <Plus className="h-3.5 w-3.5" /> Add contact
        </Button>
      </div>

      {contacts.length === 0 ? (
        <p className="text-center py-8 text-muted-foreground">No contact persons yet.</p>
      ) : (
        <div className="space-y-2">
          {contacts.map((c: any) => (
            <Card key={c.id}>
              <CardContent className="flex items-center gap-4 p-4">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium">{c.full_name}</span>
                    {c.is_primary && <Star className="h-3.5 w-3.5 text-yellow-500 fill-yellow-500" />}
                    <Badge variant="outline" className={`text-xs ${roleColors[c.role] || ""}`}>
                      {roleLabels[c.role] || c.role}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                    {c.email && <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{c.email}</span>}
                    {c.phone && <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{c.phone}</span>}
                  </div>
                  {c.notes && <p className="text-xs text-muted-foreground mt-1">{c.notes}</p>}

                  {/* ID Document display */}
                  <div className="flex items-center gap-2 mt-2">
                    {c.id_document_path ? (
                      <Button
                        variant="outline"
                        size="sm"
                        className="gap-1.5 text-xs h-7"
                        onClick={() => handleViewIdDoc(c.id_document_path)}
                      >
                        {isImageFile(c.id_document_path) ? <Image className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                        View ID
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <IdCard className="h-3 w-3" /> No ID document
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="gap-1 text-xs h-7"
                      disabled={uploadingFor === c.id}
                      onClick={() => {
                        setUploadingFor(c.id);
                        replaceInputRef.current?.click();
                      }}
                    >
                      <Upload className="h-3 w-3" />
                      {c.id_document_path ? "Replace" : "Upload"}
                    </Button>
                    <input
                      ref={replaceInputRef}
                      type="file"
                      accept="image/*,.pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file && uploadingFor) handleReplaceIdDoc(uploadingFor, file);
                        e.target.value = "";
                      }}
                    />
                  </div>
                </div>
                <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(c.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Add Contact Person</DialogTitle></DialogHeader>
          <form onSubmit={handleCreate} className="space-y-4">
            <div className="space-y-2">
              <Label>Full Name *</Label>
              <Input required value={form.full_name} onChange={(e) => setForm((f) => ({ ...f, full_name: e.target.value }))} />
            </div>
            <div className="grid gap-4 grid-cols-2">
              <div className="space-y-2">
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))} />
              </div>
              <div className="space-y-2">
                <Label>Phone</Label>
                <Input value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
              </div>
            </div>
            <div className="grid gap-4 grid-cols-2">
              <div className="space-y-2">
                <Label>Role</Label>
                <Select value={form.role} onValueChange={(v) => setForm((f) => ({ ...f, role: v }))}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(roleLabels).map(([k, v]) => (
                      <SelectItem key={k} value={k}>{v}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input type="checkbox" checked={form.is_primary} onChange={(e) => setForm((f) => ({ ...f, is_primary: e.target.checked }))} className="rounded" />
                  Primary contact
                </label>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Input value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))} />
            </div>
            <div className="space-y-2">
              <Label className="flex items-center gap-1.5"><IdCard className="h-3.5 w-3.5" /> ID Document (photo or PDF)</Label>
              <Input
                ref={fileInputRef}
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => setIdFile(e.target.files?.[0] || null)}
              />
              {idFile && <p className="text-xs text-muted-foreground">{idFile.name}</p>}
            </div>
            <div className="flex gap-2 pt-2">
              <Button type="submit" disabled={createContact.isPending}>{createContact.isPending ? "Adding…" : "Add contact"}</Button>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
