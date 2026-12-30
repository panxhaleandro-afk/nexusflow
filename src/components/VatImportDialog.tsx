import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Loader2, Upload, Mail, ExternalLink, CheckCircle2, AlertTriangle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { userStoragePath } from "@/lib/storagePath";
import { useAuth } from "@/contexts/AuthContext";
import { useClients } from "@/hooks/useClients";
import { useDeadlines } from "@/hooks/useDeadlines";
import { useCompanyProfile } from "@/hooks/useCompanyProfile";
import { matchVatDeadline, VAT_CATEGORY } from "@/lib/vat/deadlineMatch";
import { useToast } from "@/hooks/use-toast";
import { ToastAction } from "@/components/ui/toast";
import { Checkbox } from "@/components/ui/checkbox";
import { useCanSendEmail, useConfirmEmail, useSendClientEmail } from "@/hooks/useClientEmail";
import { buildVatEmail, buildVaEmail, vaDueDate, vatPaymentDueDate, vatPeriodLabel, type VatLang } from "@/lib/vat/vatEmail";
import { buildEpcPayload, epcQrDataUrl } from "@/lib/vat/epcQr";
import { SPF_BIC, isValidIban, resolveSpfIban } from "@/lib/vat/spfAccounts";
import { isValidOgm, formatOgm, ogmDigits, resolveFiscalOgm } from "@/lib/vat/ogm";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Optional deadline the file belongs to (from a deadline row). */
  deadline?: any;
}

interface Parsed {
  vatNumber?: string | null; year?: number | null; month?: number | null; quarter?: number | null;
  case71: number; case72: number; ogm?: string | null; format: "pdf" | "xml";
  spfIban?: string | null; spfBic?: string | null; documentType?: "vat" | "va"; amountDue?: number; dueDate?: string | null;
}

const QR_TOKEN = "{{QR_CODE}}";
const MYMINFIN_URL = "https://eservices.minfin.fgov.be/myminfin-web/";
const digits = (s?: string | null) => (s || "").replace(/[^0-9]/g, "").replace(/^0+/, "");

export default function VatImportDialog({ open, onOpenChange, deadline }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const { data: clients = [] } = useClients();
  const { data: deadlines = [] } = useDeadlines();
  const { data: profile } = useCompanyProfile();
  const canSend = useCanSendEmail();
  const sendEmail = useSendClientEmail();
  const confirmEmail = useConfirmEmail();
  /** What an earlier attempt already saved, so trying again neither saves nor sends it twice. */
  const saved = useRef<{ file: File; clientId: string; documentId: string; submissionId?: string; requestId: string } | null>(null);
  const [attach, setAttach] = useState(true);

  const [file, setFile] = useState<File | null>(null);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [clientId, setClientId] = useState<string>("");
  /** The deadline the user chose; until then it follows the client and the period. */
  const [pickedDeadline, setPickedDeadline] = useState<string | null>(null);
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
  const [kind, setKind] = useState<"vat" | "va">(deadline?.category === "advance_payment" ? "va" : "vat");
  const [vaAmount, setVaAmount] = useState(0);
  const [docIban, setDocIban] = useState<string | null>(null);
  const [docBic, setDocBic] = useState<string | null>(null);
  const [docDue, setDocDue] = useState<string | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      saved.current = null; setAttach(true);
      setFile(null); setParsed(null); setClientId(""); setPickedDeadline(null); setEdited(false);
      setCase71(0); setCase72(0); setOgm(""); setSubject(""); setBody("");
      setVaAmount(0); setDocIban(null); setDocBic(null); setDocDue(null); setQrPreview(null);
      setKind(deadline?.category === "advance_payment" ? "va" : "vat");
    }
  }, [open]);

  const client: any = clients.find((c: any) => c.id === clientId);
  const clientVatDeadlines = useMemo(
    () => (deadlines as any[]).filter((d) => d.client_id === clientId && d.category === VAT_CATEGORY[kind] && d.status !== "completed"),
    [deadlines, clientId, kind],
  );

  const period = { year, month: periodKind === "month" ? periodNo : null, quarter: periodKind === "quarter" ? periodNo : null };
  const openedFor = deadline && deadline.client_id === clientId && deadline.category === VAT_CATEGORY[kind] ? deadline.id : null;
  const deadlineId: string = pickedDeadline ?? openedFor ?? matchVatDeadline(deadlines as any[], { clientId, kind, ...period }) ?? "none";
  const dueDate = docDue || (kind === "va" ? vaDueDate(year, periodNo) : vatPaymentDueDate(period));
  const spfIban = resolveSpfIban(kind, docIban, kind === "va" ? profile?.spf_va_iban : profile?.spf_vat_iban);
  const spfBic = (isValidIban(docIban) && docBic) || (kind === "va" ? profile?.spf_va_bic : profile?.spf_vat_bic) || SPF_BIC;
  const amountToPay = kind === "va" ? vaAmount : case71;
  const epc = buildEpcPayload({ name: "SPF Finances", iban: spfIban, bic: spfBic, amount: amountToPay, ogm: ogm && isValidOgm(ogm) ? ogm : null });
  const periodLabel = vatPeriodLabel(period, lang);
  const ogmOk = !ogm || isValidOgm(ogm);

  // Rebuild the e-mail draft whenever the data changes, unless the user edited it.
  useEffect(() => {
    if (!parsed || edited) return;
    const common = { lang, clientName: client?.company_name || "", dueDate, spfIban, spfBic, ogm: ogm && isValidOgm(ogm) ? ogm : null, firmName: profile?.company_name, qrUrl: epc ? QR_TOKEN : null };
    const e = kind === "va"
      ? buildVaEmail({ ...common, year, quarter: periodNo, amount: vaAmount })
      : buildVatEmail({ ...common, periodLabel, case71, case72 });
    setSubject(e.subject); setBody(e.body);
  }, [parsed, edited, lang, client?.company_name, periodLabel, case71, case72, dueDate, ogm, profile, kind, vaAmount, spfIban, spfBic, year, periodNo, !!epc]);

  useEffect(() => {
    let live = true;
    if (!epc) { setQrPreview(null); return; }
    epcQrDataUrl(epc).then((u) => live && setQrPreview(u));
    return () => { live = false; };
  }, [epc]);

  useEffect(() => {
    if (client) setOgm(resolveFiscalOgm(kind, client, parsed?.documentType === kind || (!parsed?.documentType && kind === "vat") ? parsed?.ogm : null) ?? "");
  }, [clientId, kind]);

  const kindRef = { current: kind } as { current: "vat" | "va" };
  const pickClient = (id: string, docOgm?: string | null) => {
    setClientId(id);
    const c: any = clients.find((x: any) => x.id === id);
    if (!c) return;
    setLang(((c.preferred_language as VatLang) || "fr"));
    setRecipient(c.email || "");
    setOgm(resolveFiscalOgm(kindRef.current, c, docOgm) ?? "");
    setPickedDeadline(null);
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
      if (r.spfIban) setDocIban(r.spfIban);
      if (r.spfBic) setDocBic(r.spfBic);
      if (r.dueDate) setDocDue(r.dueDate);
      if (r.documentType === "va") { setKind("va"); kindRef.current = "va"; setVaAmount(Number(r.amountDue) || 0); setPeriodKind("quarter"); }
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

  const send = async (byApp: boolean) => {
    if (!user || !file || !client) return;
    if (!ogmOk) { toast({ title: "Communication structurée invalide", variant: "destructive" }); return; }
    setSaving(true);
    try {
      const dl = deadlineId !== "none" ? deadlineId : null;
      let work = saved.current;
      if (!work || work.file !== file || work.clientId !== client.id) {
        const ext = file.name.split(".").pop();
        const path = userStoragePath(user.id, client.id, "vat", `${year}-${periodKind === "month" ? "M" : "T"}${periodNo}-${Date.now()}.${ext}`);
        const { error: upErr } = await supabase.storage.from("client-documents").upload(path, file);
        if (upErr) throw upErr;
        const { data: doc, error: docErr } = await supabase.from("documents").insert({
          client_id: client.id, deadline_id: dl, file_path: path, file_name: file.name,
          document_type: "vat_return", created_by: user.id, tags: ["TVA", periodLabel],
        }).select("id").single();
        if (docErr) throw docErr;
        work = saved.current = { file, clientId: client.id, documentId: doc.id, requestId: crypto.randomUUID() };
      }
      // QR code: stored with the client's documents and linked from the e-mail.
      let finalBody = body;
      if (epc && finalBody.includes(QR_TOKEN)) {
        const dataUrl = await epcQrDataUrl(epc);
        const blob = await (await fetch(dataUrl)).blob();
        const qrPath = userStoragePath(user.id, client.id, "vat", `qr-${kind}-${year}-${periodNo}-${Date.now()}.png`);
        const { error: qrErr } = await supabase.storage.from("client-documents").upload(qrPath, blob, { contentType: "image/png" });
        if (qrErr) throw qrErr;
        const { data: signed } = await supabase.storage.from("client-documents").createSignedUrl(qrPath, 60 * 60 * 24 * 30);
        if (!signed?.signedUrl) throw new Error("Lien du QR code indisponible");
        finalBody = finalBody.split(QR_TOKEN).join(signed.signedUrl);
      }
      // The database sets email_sent_at and completes the deadline once the e-mail has really left.
      const submission = {
        kind, amount_due: amountToPay, spf_iban: spfIban, spf_bic: spfBic,
        created_by: user.id, client_id: client.id, deadline_id: dl, period: kind === "va" ? `VA T${periodNo} ${year}` : vatPeriodLabel(period, "fr"),
        case_71: case71, case_72: case72, ogm: ogm ? ogmDigits(ogm) : null, payment_due_date: dueDate,
        source_format: parsed?.format || "pdf", source_document_id: work.documentId, email_subject: subject, language: lang,
      };
      const { data: sub, error: subErr } = work.submissionId
        ? await supabase.from("vat_submissions").update(submission).eq("id", work.submissionId).select("id").single()
        : await supabase.from("vat_submissions").insert(submission).select("id").single();
      if (subErr) throw subErr;
      work.submissionId = sub.id;
      const clientPatch: { vat_payment_reference?: string; va_payment_reference?: string; preferred_language?: string } = {};
      if (ogm && kind === "vat" && client.vat_payment_reference !== ogmDigits(ogm)) clientPatch.vat_payment_reference = ogmDigits(ogm);
      if (ogm && kind === "va" && client.va_payment_reference !== ogmDigits(ogm)) clientPatch.va_payment_reference = ogmDigits(ogm);
      if (lang !== client.preferred_language) clientPatch.preferred_language = lang;
      if (Object.keys(clientPatch).length) await supabase.from("clients").update(clientPatch).eq("id", client.id);

      if (byApp) {
        const r = await sendEmail.mutateAsync({
          requestId: work.requestId, clientId: client.id, subject, body: finalBody, deadlineId: dl,
          documentId: attach ? work.documentId : null, vatSubmissionId: work.submissionId,
        });
        const left = r.status !== "failed" && r.status !== "sending";
        toast(left ? { title: "Déclaration enregistrée et e-mail envoyé", description: `À ${client.email}` }
          : { title: "Déclaration enregistrée, e-mail pas envoyé", description: `${r.error ?? ""} Réessayez depuis l'onglet E-mails du client.`.trim(), variant: "destructive" });
      } else {
        const { data: mail, error: mailErr } = await supabase.from("client_correspondence").insert({
          client_id: client.id, deadline_id: dl, subject, body: finalBody, recipient_email: recipient || null, created_by: user.id, vat_submission_id: work.submissionId,
        }).select("id").single();
        if (mailErr) throw mailErr;
        window.open(`mailto:${recipient}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(finalBody)}`, "_blank");
        toast({
          title: "Déclaration enregistrée", description: "Joignez le fichier si besoin, puis confirmez l'envoi pour terminer l'échéance.", duration: 30_000,
          action: <ToastAction altText="Marquer comme envoyé" onClick={() => confirmEmail.mutate(mail.id, { onError: (e) => toast({ title: "Confirmation impossible", description: e.message, variant: "destructive" }) })}>Marquer comme envoyé</ToastAction>,
        });
      }
      ["deadlines", "clients", "vat_submissions", "documents", "client_correspondence"].forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
      onOpenChange(false);
    } catch (e: any) {
      toast({ title: "Envoi impossible", description: e.message, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const sendable = canSend && !!client?.email;
  const outcome = kind === "va" ? "Versement anticipé" : case71 > 0 ? "À payer" : case72 > 0 ? "À récupérer" : "Déclaration à zéro";

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importer une déclaration TVA ou un versement anticipé</DialogTitle>
          <DialogDescription>Accusé Intervat (PDF), XML Intervat, XML du logiciel comptable ou avis de versement anticipé.</DialogDescription>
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
                <Label>Type</Label>
                <Select value={kind} onValueChange={(v: any) => { setKind(v); setPickedDeadline(null); kindRef.current = v; setEdited(false); if (v === "va") setPeriodKind("quarter"); }}>
                  <SelectTrigger aria-label="Type de document"><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="vat">Déclaration TVA</SelectItem><SelectItem value="va">Versement anticipé</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Compte SPF {docIban ? "(lu dans le document)" : "(par défaut)"}</Label>
                <Input value={`${spfIban} · ${spfBic}`} readOnly />
              </div>
              <div className="space-y-1">
                <Label>Client</Label>
                <Select value={clientId} onValueChange={(v) => pickClient(v)}>
                  <SelectTrigger aria-label="Client"><SelectValue placeholder="Choisir un client" /></SelectTrigger>
                  <SelectContent>{(clients as any[]).map((c) => <SelectItem key={c.id} value={c.id}>{c.company_name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <Label>Échéance TVA liée</Label>
                <Select value={deadlineId} onValueChange={setPickedDeadline}>
                  <SelectTrigger aria-label="Échéance TVA liée"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Aucune</SelectItem>
                    {clientVatDeadlines.map((d) => <SelectItem key={d.id} value={d.id}>{d.title} ({d.due_date})</SelectItem>)}
                  </SelectContent>
                </Select>
                {clientId && deadlineId === "none" && pickedDeadline === null && (
                  <p className="text-xs text-muted-foreground">Aucune échéance ouverte pour cette période. Choisissez-en une si besoin.</p>
                )}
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
              {kind === "va" ? (
              <div className="space-y-1 col-span-2">
                <Label htmlFor="va-amount">Montant du versement anticipé</Label>
                <Input id="va-amount" type="number" step="0.01" value={vaAmount} onChange={(e) => setVaAmount(Number(e.target.value) || 0)} />
              </div>
              ) : <>
              <div className="space-y-1">
                <Label htmlFor="vat-c71">Case 71 (à payer)</Label>
                <Input id="vat-c71" type="number" step="0.01" value={case71} onChange={(e) => setCase71(Number(e.target.value) || 0)} />
              </div>
              <div className="space-y-1">
                <Label htmlFor="vat-c72">Case 72 (à récupérer)</Label>
                <Input id="vat-c72" type="number" step="0.01" value={case72} onChange={(e) => setCase72(Number(e.target.value) || 0)} />
              </div>
              </>}
              <div className="space-y-1">
                <Label htmlFor="vat-ogm">Communication structurée</Label>
                <Input id="vat-ogm" placeholder="+++000/0000/00000+++" value={ogm} onChange={(e) => setOgm(e.target.value)} onBlur={() => isValidOgm(ogm) && setOgm(formatOgm(ogm))} />
                <a href={MYMINFIN_URL} target="_blank" rel="noreferrer" className="text-xs text-primary underline">Retrouver la communication dans MyMinfin</a>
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

            {qrPreview && (
              <div className="flex items-center gap-3 rounded-md border p-3">
                <img src={qrPreview} alt="QR code de paiement" className="h-28 w-28" />
                <p className="text-xs text-muted-foreground">Ce QR code de paiement sera enregistré avec les documents du client, et son lien sera ajouté à l'e-mail.</p>
              </div>
            )}
            <div className="space-y-1">
              <Label htmlFor="vat-to">Destinataire</Label>
              <Input id="vat-to" type="email" value={recipient} readOnly={sendable} onChange={(e) => setRecipient(e.target.value)} />
              {sendable && <p className="text-xs text-muted-foreground">Adresse de la fiche du client.</p>}
            </div>
            <div className="space-y-1">
              <Label htmlFor="vat-subject">Objet</Label>
              <Input id="vat-subject" value={subject} onChange={(e) => { setSubject(e.target.value); setEdited(true); }} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="vat-body">Message</Label>
              <Textarea id="vat-body" rows={12} value={body} onChange={(e) => { setBody(e.target.value); setEdited(true); }} />
            </div>
            {sendable && (
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={attach} onCheckedChange={(v) => setAttach(v === true)} /> Joindre {file?.name}
              </label>
            )}
          </div>
        )}

        {parsed && (
          <DialogFooter className="gap-2 sm:flex-wrap sm:space-x-0">
            <Button variant="outline" onClick={() => { setParsed(null); setFile(null); }}>Changer de fichier</Button>
            <Button variant={sendable ? "outline" : "default"} onClick={() => send(false)} disabled={!client || saving || !ogmOk} className="gap-2">
              {saving && !sendable ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />} Enregistrer et ouvrir ma messagerie
            </Button>
            {sendable && (
              <Button onClick={() => send(true)} disabled={saving || !ogmOk || !subject.trim() || !body.trim()} className="gap-2">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Enregistrer et envoyer
              </Button>
            )}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
