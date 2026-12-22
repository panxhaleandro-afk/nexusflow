import { useState, useRef } from "react";
import {
  useContactPersons,
  useCreateContactPerson,
  useUpdateContactPerson,
  useDeleteContactPerson,
} from "@/hooks/useContactPersons";
import { supabase } from "@/integrations/supabase/client";
import { userStoragePath } from "@/lib/storagePath";
import { useAuth } from "@/contexts/AuthContext";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useToast } from "@/hooks/use-toast";
import { Plus, Trash2, Mail, Phone, Star, IdCard, Upload, FileText, Image, Pencil, X, Check } from "lucide-react";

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

interface EditForm {
  full_name: string;
  email: string;
  phone: string;
  role: string;
  is_primary: boolean;
  notes: string;
}

export default function ContactPersonsTab({ clientId }: { clientId: string }) {
  const { data: contacts = [], isLoading } = useContactPersons(clientId);
  const createContact = useCreateContactPerson();
  const updateContact = useUpdateContactPerson();
  const deleteContact = useDeleteContactPerson();
  const { user } = useAuth();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [form, setForm] = useState({ full_name: "", email: "", phone: "", role: "other", is_primary: false, notes: "" });
  const [idFile, setIdFile] = useState<File | null>(null);
  const [uploadingFor, setUploadingFor] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<EditForm>({ full_name: "", email: "", phone: "", role: "other", is_primary: false, notes: "" });
  const [saving, setSaving] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const replaceInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const uploadFile = async (file: File, contactId: string) => {
    if (!user) throw new Error("Not signed in");
    const ext = file.name.split(".").pop();
    const path = userStoragePath(user.id, clientId, "contacts", contactId, `id-document.${ext}`);
    const { error } = await supabase.storage.from("client-documents").upload(path, file, { upsert: true });
    if (error) throw error;
    return path;
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const result = await createContact.mutateAsync({ client_id: clientId, ...form });
      // The contact exists from here on: close the form first, so a failed upload cannot lead to a duplicate.
      const file = idFile;
      setDialogOpen(false);
      setForm({ full_name: "", email: "", phone: "", role: "other", is_primary: false, notes: "" });
      setIdFile(null);
      if (file) {
        try {
          const path = await uploadFile(file, result.id);
          await updateContact.mutateAsync({ id: result.id, client_id: clientId, id_document_path: path });
        } catch (err: any) {
          toast({ title: "Contact added without its ID document", description: `${err.message} — add the document from the contact's card.`, variant: "destructive" });
          return;
        }
      }
      toast({ title: "Contact added" });
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    }
  };

  const startEdit = (c: any) => {
    setEditingId(c.id);
    setEditForm({
      full_name: c.full_name || "",
      email: c.email || "",
      phone: c.phone || "",
      role: c.role || "other",
      is_primary: c.is_primary || false,
      notes: c.notes || "",
    });
  };

  const cancelEdit = () => {
    setEditingId(null);
  };

  const saveEdit = async (contactId: string) => {
    if (!editForm.full_name.trim()) {
      toast({ title: "Name is required", variant: "destructive" });
      return;
    }
    setSaving(true);
    try {
      await updateContact.mutateAsync({
        id: contactId,
        client_id: clientId,
        full_name: editForm.full_name.trim(),
        email: editForm.email.trim() || null,
        phone: editForm.phone.trim() || null,
        role: editForm.role,
        is_primary: editForm.is_primary,
        notes: editForm.notes.trim() || null,
      });
      toast({ title: "Contact updated" });
      setEditingId(null);
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" });
    } finally {
      setSaving(false);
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
          {contacts.map((c: any) => {
            const isEditing = editingId === c.id;

            return (
              <Card key={c.id}>
                <CardContent className="p-4">
                  {isEditing ? (
                    /* ---- EDIT MODE ---- */
                    <div className="space-y-3">
                      <div className="space-y-1.5">
                        <Label className="text-xs">Full Name *</Label>
                        <Input
                          value={editForm.full_name}
                          onChange={(e) => setEditForm((f) => ({ ...f, full_name: e.target.value }))}
                          className="h-8 text-sm"
                        />
                      </div>
                      <div className="grid gap-3 grid-cols-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Email</Label>
                          <Input
                            type="email"
                            value={editForm.email}
                            onChange={(e) => setEditForm((f) => ({ ...f, email: e.target.value }))}
                            className="h-8 text-sm"
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label className="text-xs">Phone</Label>
                          <Input
                            value={editForm.phone}
                            onChange={(e) => setEditForm((f) => ({ ...f, phone: e.target.value }))}
                            className="h-8 text-sm"
                          />
                        </div>
                      </div>
                      <div className="grid gap-3 grid-cols-2">
                        <div className="space-y-1.5">
                          <Label className="text-xs">Role</Label>
                          <Select value={editForm.role} onValueChange={(v) => setEditForm((f) => ({ ...f, role: v }))}>
                            <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {Object.entries(roleLabels).map(([k, v]) => (
                                <SelectItem key={k} value={k}>{v}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="flex items-end pb-1">
                          <label className="flex items-center gap-2 text-xs cursor-pointer">
                            <input
                              type="checkbox"
                              checked={editForm.is_primary}
                              onChange={(e) => setEditForm((f) => ({ ...f, is_primary: e.target.checked }))}
                              className="rounded"
                            />
                            Primary contact
                          </label>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs">Notes</Label>
                        <Input
                          value={editForm.notes}
                          onChange={(e) => setEditForm((f) => ({ ...f, notes: e.target.value }))}
                          className="h-8 text-sm"
                        />
                      </div>

                      {/* ID Document in edit mode */}
                      <div className="flex items-center gap-2">
                        {c.id_document_path ? (
                          <Button variant="outline" size="sm" className="gap-1.5 text-xs h-7" onClick={() => handleViewIdDoc(c.id_document_path)}>
                            {isImageFile(c.id_document_path) ? <Image className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                            View ID
                          </Button>
                        ) : (
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <IdCard className="h-3 w-3" /> No ID document
                          </span>
                        )}
                        <Button
                          variant="ghost" size="sm" className="gap-1 text-xs h-7"
                          disabled={uploadingFor === c.id}
                          onClick={() => replaceInputRefs.current[c.id]?.click()}
                        >
                          <Upload className="h-3 w-3" />
                          {c.id_document_path ? "Replace" : "Upload"}
                        </Button>
                        <input
                          ref={(el) => { replaceInputRefs.current[c.id] = el; }}
                          type="file"
                          accept="image/*,.pdf"
                          className="hidden"
                          onChange={(e) => {
                            const file = e.target.files?.[0];
                            if (file) handleReplaceIdDoc(c.id, file);
                            e.target.value = "";
                          }}
                        />
                      </div>

                      <div className="flex gap-2 pt-1">
                        <Button size="sm" className="gap-1 h-7 text-xs" onClick={() => saveEdit(c.id)} disabled={saving}>
                          <Check className="h-3 w-3" /> {saving ? "Saving…" : "Save"}
                        </Button>
                        <Button size="sm" variant="outline" className="gap-1 h-7 text-xs" onClick={cancelEdit}>
                          <X className="h-3 w-3" /> Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    /* ---- VIEW MODE ---- */
                    <div className="flex items-center gap-4">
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

                        <div className="flex items-center gap-2 mt-2">
                          {c.id_document_path ? (
                            <Button variant="outline" size="sm" className="gap-1.5 text-xs h-7" onClick={() => handleViewIdDoc(c.id_document_path)}>
                              {isImageFile(c.id_document_path) ? <Image className="h-3 w-3" /> : <FileText className="h-3 w-3" />}
                              View ID
                            </Button>
                          ) : (
                            <span className="text-xs text-muted-foreground flex items-center gap-1">
                              <IdCard className="h-3 w-3" /> No ID document
                            </span>
                          )}
                          <Button
                            variant="ghost" size="sm" className="gap-1 text-xs h-7"
                            disabled={uploadingFor === c.id}
                            onClick={() => replaceInputRefs.current[c.id]?.click()}
                          >
                            <Upload className="h-3 w-3" />
                            {c.id_document_path ? "Replace" : "Upload"}
                          </Button>
                          <input
                            ref={(el) => { replaceInputRefs.current[c.id] = el; }}
                            type="file"
                            accept="image/*,.pdf"
                            className="hidden"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (file) handleReplaceIdDoc(c.id, file);
                              e.target.value = "";
                            }}
                          />
                        </div>
                      </div>
                      <div className="flex flex-col gap-1 shrink-0">
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-foreground" onClick={() => startEdit(c)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => handleDelete(c.id)}>
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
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
