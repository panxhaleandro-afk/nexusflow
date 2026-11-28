import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Upload, Mail, CheckCircle2, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useClients } from "@/hooks/useClients";
import { useDeadlines } from "@/hooks/useDeadlines";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { useToast } from "@/hooks/use-toast";
import { buildVatEmail, vatPaymentDueDate, vatPeriodLabel, type VatLang } from "@/lib/vat/vatEmail";
import { isValidOgm, formatOgm, ogmDigits } from "@/lib/vat/ogm";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Optional deadline the file belongs to (from a deadline row). */
  deadline?: any;
}

interface Parsed {
  vatNumber?: string | null; year?: number | null; month?: number | null; quarter?: number | null;
  case71: number; case72: number; ogm?: string | null; format: "pdf" | "xml";
}

const digits = (s?: string | null) => (s || "").replace(/[^0-9]/g, "").replace(/^0+/, "");

export default function VatImportDialog({ open, onOpenChange, deadline }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: clients = [] } = useClients();
  const { data: deadlines = [] } = useDeadlines();
  const { data: profile } = useCompanyProfile();

  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [clientId, setClientId] = useState<string>("");
  const [deadlineId, setDeadlineId] = useState<string>("none");
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [periodKind, setPeriodKind] = useState<"month" | "quarter">("quarter");
  const [periodNo, setPeriodNo] = useState<number>(1);
  const [case71, setCase71] = useState(0);
  const [case72, setCase72] = useState(0);
  const [ogm, setOgm] = useState("");
  const [lang, setLang] = useState<VatLang>("fr");
  const [recipient, setRecipient] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [edited, setEdited] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);

  useEffect(() => {
    if (!open) {
      setFile(null); setParsed(null); setClientId(""); setDeadlineId("none"); setEdited(false);
      setCase71(0); setCase72(0); setOgm(""); setSubject(""); setBody("");
    }
  }, [open]);

  const client: any = clients.find((c: any) => c.id === clientId);
  const clientVatDeadlines = useMemo(
    () => (deadlines as any[]).filter((d) => d.client_id === clientId && d.category === "vat_return" && d.status !== "completed"),
    [deadlines, clientId],
  );

  const period = { year, month: periodKind === "month" ? periodNo : null, quarter: periodKind === "quarter" ? periodNo : null };
  const dueDate = vatPaymentDueDate(period);
  const periodLabel = vatPeriodLabel(period, lang);
  const ogmOk = !ogm || isValidOgm(ogm);

  // Rebuild the e-mail draft whenever the data changes, unless the user edited it.
  useEffect(() => {
    if (!parsed || edited) return;
    const e = buildVatEmail({
      lang, clientName: client?.company_name || "", periodLabel, case71, case72, dueDate,
      spfIban: (profile as any)?.spf_vat_iban || "BE39679200229319",
      spfBic: (profile as any)?.spf_vat_bic || "PCHQBEBB",
      ogm: ogm && isValidOgm(ogm) ? ogm : null,
      firmName: profile?.company_name,
    });
    setSubject(e.subject); setBody(e.body);
  }, [parsed, edited, lang, client?.company_name, periodLabel, case71, case72, dueDate, ogm, profile]);

  const pickClient = (id: string, docOgm?: string | null) => {
    setClientId(id);
    const c: any = clients.find((x: any) => x.id === id);
    if (!c) return;
    setLang(((c.preferred_language as VatLang) || "fr"));
    setRecipient(c.email || "");
    if (!docOgm && c.vat_payment_reference) setOgm(formatOgm(c.vat_payment_reference));
    const open = (deadlines as any[]).filter((d) => d.client_id === id && d.category === "vat_return" && d.status !== "completed")
      .sort((a, b) => a.due_date.localeCompare(b.due_date));
    setDeadlineId(deadline?.id || open[0]?.id || "none");
  };

  const analyse = async (f: File) => {
    const isXml = /\.(xml|vat)$/i.test(f.name) || /xml/i.test(f.type);
    if (!isXml && f.type !== "application/pdf") {
      toast({ title: "Format non pris en charge", description: "Déposez un PDF ou un XML.", variant: "destructive" });
      return;
    }
    setFile(f); setParsing(true);
    try {
      const { data: s } = await supabase.auth.getSession();
      const fd = new FormData();
      fd.append("file", f);
      fd.append("clientName", deadline?.clients?.company_name || "");
      fd.append("deadlineTitle", deadline?.title || "");
      fd.append("category", "vat_return");
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/parse-vat-pdf`, {
        method: "POST", headers: { Authorization: `Bearer ${s?.session?.access_token}` }, body: fd,
      });
      const json = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(json.error || "Analyse impossible");
      const r: Parsed = json.result;
      setParsed(r);
      setCase71(Number(r.case71) || 0);
      setCase72(Number(r.case72) || 0);
      if (r.year) setYear(r.year);
      if (r.month) { setPeriodKind("month"); setPeriodNo(r.month); }
      else if (r.quarter) { setPeriodKind("quarter"); setPeriodNo(r.quarter); }
      if (r.ogm) setOgm(formatOgm(r.ogm));
      const match = deadline?.client_id
        ? deadline.client_id
        : (clients as any[]).find((c) => r.vatNumber && (digits(c.vat_number) === digits(r.vatNumber) || digits(c.company_number) === digits(r.vatNumber)))?.id;
      if (match) pickClient(match, r.ogm);
      else toast({ title: "Client non reconnu", description: "Choisissez le client manuellement." });
    } catch (e: any) {
      toast({ title: "Lecture impossible", description: e.message, variant: "destructive" });
      setFile(null);
    } finally {
      setParsing(false);
    }
  };

  const send = async () => {
    if (!user || !file || !client) return;
    if (!ogmOk) { toast({ title: "Communication structurée invalide", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `${client.id}/vat/${year}-${periodKind === "month" ? "M" : "T"}${periodNo}-${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("client-documents").upload(path, file);
      if (upErr) throw upErr;
      const dl = deadlineId !== "none" ? deadlineId : null;
      const { data: doc, error: docErr } = await supabase.from("documents").insert({
        client_id: client.id, deadline_id: dl, file_path: path, file_name: file.name,
        document_type: "vat_return", created_by: user.id, tags: ["TVA", periodLabel],
      }).select("id").single();
      if (docErr) throw docErr;
      const { error: subErr } = await supabase.from("vat_submissions").insert({
        created_by: user.id, client_id: client.id, deadline_id: dl, period: vatPeriodLabel(period, "fr"),
        case_71: case71, case_72: case72, ogm: ogm ? ogmDigits(ogm) : null, payment_due_date: dueDate,
        source_format: parsed?.format || "pdf", source_document_id: doc.id, email_subject: subject,
        email_sent_at: new Date().toISOString(), language: lang,
      });
      if (subErr) throw subErr;
      await supabase.from("client_correspondence").insert({
        client_id: client.id, deadline_id: dl, subject, body, recipient_email: recipient || null, created_by: user.id,
      });
      if (dl) await supabase.from("deadlines").update({ status: "completed", completed_at: new Date().toISOString() }).eq("id", dl);
      const clientPatch: { vat_payment_reference?: string; preferred_language?: string } = {};
      if (ogm && !client.vat_payment_reference) clientPatch.vat_payment_reference = ogmDigits(ogm);
      if (lang !== client.preferred_language) clientPatch.preferred_language = lang;
      if (Object.keys(clientPatch).length) await supabase.from("clients").update(clientPatch).eq("id", client.id);

      window.open(`mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`, "_blank");
      ["deadlines", "clients", "vat_submissions", "documents"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      toast({ title: "Déclaration enregistrée", description: "L'e-mail s'ouvre dans votre messagerie ; joignez-y le fichier si besoin." });
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: "Enregistrement impossible", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const outcome = case71 > 0 ? "À payer" : case72 > 0 ? "À récupérer" : "Déclaration à zéro";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer une déclaration TVA</DialogTitle>
          <DialogDescription>Accusé Intervat (PDF), XML Intervat ou XML du logiciel comptable.</DialogDescription>
        </DialogHeader>

        {!parsed ? (
          <label
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files?.[0]; if (f) analyse(f); }}
            className={`flex flex-col items-center justify-center gap-3 rounded-lg border-2 border-dashed p-10 text-center cursor-pointer transition-colors ${dragOver ? "border-primary bg-primary/5" : "border-border"}`}
          >
            {parsing ? <Loader2 className="h-8 w-8 animate-spin text-primary" /> : <Upload className="h-8 w-8 text-muted-foreground" />}
            <span className="text-sm font-medium">{parsing ? `Lecture de ${file?.name}…` : "Glissez le fichier ici ou cliquez pour choisir"}</span>
            <span className="text-xs text-muted-foreground">PDF ou XML, 10 Mo maximum</span>
            <input type="file" className="hidden" accept="application/pdf,.xml,.vat,text/xml,application/xml" disabled={parsing}
              aria-label="Fichier de déclaration TVA"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) analyse(f); }} />
          </label>
        ) : (
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-sm">
              <CheckCircle2 className="h-4 w-4 text-primary" />
              <span>{file?.name}</span>
              <Badge variant="outline">{parsed.format.toUpperCase()}</Badge>
              <Badge>{outcome}</Badge>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label>Client</Label>
                <Select value={clientId} onValueChange={(v) => pickClient(v)}>
                  <SelectTrigger aria-label="Client"><SelectValue placeholder="Choisir un client" /></SelectTrigger>
                  <SelectContent>{(clients as any[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Échéance TVA liée</Label>
                <Select value={deadlineId} onValueChange={setDeadlineId}>
                  <SelectTrigger aria-label="Échéance TVA liée"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Aucune</SelectItem>
                    {clientVatDeadlines.map((d) => <SelectItem key={d.id} value={d.id}>{d.title} ({d.due_date})</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Période</Label>
                <div className="flex gap-2">
                  <Select value={periodKind} onValueChange={(v: any) => { setPeriodKind(v); setPeriodNo(1); }}>
                    <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="month">Mois</SelectItem><SelectItem value="quarter">Trimestre</SelectItem></SelectContent>
                  </Select>
                  <Input type="number" min={1} max={periodKind === "month" ? 12 : 4} value={periodNo} onChange={(e) => setPeriodNo(Number(e.target.value) || 1)} className="w-20" aria-label="Numéro de période" />
                  <Input type="number" value={year} onChange={(e) => setYear(Number(e.target.value) || year)} className="w-24" aria-label="Année" />
                </div>
              </div>
              <div className="space-y-1">
                <Label>Date limite de paiement</Label>
                <Input value={dueDate} readOnly />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vat-c71">Case 71 (à payer)</Label>
                <Input id="vat-c71" type="number" step="0.01" value={case71} onChange={(e) => setCase71(Number(e.target.value) || 0)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vat-c72">Case 72 (à récupérer)</Label>
                <Input id="vat-c72" type="number" step="0.01" value={case72} onChange={(e) => setCase72(Number(e.target.value) || 0)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vat-ogm">Communication structurée</Label>
                <Input id="vat-ogm" placeholder="+++000/0000/00000+++" value={ogm} onChange={(e) => setOgm(e.target.value)} onBlur={() => isValidOgm(ogm) && setOgm(formatOgm(ogm))} />
                {!ogmOk && <p className="text-xs text-destructive flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Chiffre de contrôle incorrect</p>}
              </div>
              <div className="space-y-1">
                <Label>Langue de l'e-mail</Label>
                <Select value={lang} onValueChange={(v: any) => { setLang(v); setEdited(false); }}>
                  <SelectTrigger aria-label="Langue de l'e-mail"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="fr">Français</SelectItem><SelectItem value="nl">Nederlands</SelectItem><SelectItem value="en">English</SelectItem></SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="vat-to">Destinataire</Label>
              <Input id="vat-to" type="email" value={recipient} onChange={(e) => setRecipient(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vat-subject">Objet</Label>
              <Input id="vat-subject" value={subject} onChange={(e) => { setSubject(e.target.value); setEdited(true); }} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vat-body">Message</Label>
              <Textarea id="vat-body" rows={12} value={body} onChange={(e) => { setBody(e.target.value); setEdited(true); }} />
            </div>
          </div>
        )}

        {parsed && (
          <DialogFooter>
            <Button variant="outline" onClick={() => { setParsed(null); setFile(null); }}>Changer de fichier</Button>
            <Button onClick={send} disabled={!client || saving || !ogmOk} className="gap-2">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Enregistrer et envoyer
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
