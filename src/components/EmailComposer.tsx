import { useState, useRef } from "react";
import { useEmailTemplates, renderTemplate, getTemplateVariables, useLogCorrespondence } from "@/hooks/useEmailTemplates";
import type { EmailTemplate } from "@/hooks/useEmailTemplates";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Copy, ExternalLink, Mail, FileText, Languages, Loader2 } from "lucide-react";
import { UNFILLED_FIELD } from "../../supabase/functions/_shared/mailer";
import { useCanSendEmail, useSendClientEmail } from "@/hooks/useClientEmail";

const categoryLabels: Record<string, string> = {
  vat_return: "Déclaration TVA",
  documents_request: "Demande de documents",
  payment_reminder: "Rappel de paiement",
  annual_accounts: "Comptes annuels",
  corporate_tax: "Impôt des sociétés",
  income_tax: "IPP",
  general: "Général",
};

const languageOptions = [
  { value: "fr", label: "🇫🇷 Français" },
  { value: "nl", label: "🇧🇪 Nederlands" },
  { value: "en", label: "🇬🇧 English" },
];

/** A text written by the app itself, still to be checked by the user. */
export interface PreparedMail { subject: string; body: string; notice?: string; documentRequestId?: string; statusMonth?: string }

interface EmailComposerProps {
  prepared?: PreparedMail | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: any;
  deadline?: any;
  profile?: any;
  defaultCategory?: string;
  aiSuggestion?: {
    subject: string;
    body: string;
    clientEmail: string;
  } | null;
}

export default function EmailComposer({
  open,
  onOpenChange,
  client,
  deadline,
  profile,
  defaultCategory,
  aiSuggestion,
  prepared,
}: EmailComposerProps) {
  const { data: templates = [] } = useEmailTemplates();
  const logCorrespondence = useLogCorrespondence();
  const { toast } = useToast();
  const canSend = useCanSendEmail();
  const sendEmail = useSendClientEmail();
  // Stays the same until a definite answer, so clicking again never sends the e-mail twice.
  const requestId = useRef(crypto.randomUUID());

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("ai");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [initialized, setInitialized] = useState(false);
  const [translating, setTranslating] = useState(false);
  const [currentLang, setCurrentLang] = useState("fr");

  // Initialize with AI suggestion or first matching template
  if (open && !initialized) {
    if (prepared) {
      setSubject(prepared.subject);
      setBody(prepared.body);
    } else if (aiSuggestion) {
      setSubject(aiSuggestion.subject);
      setBody(aiSuggestion.body);
      setSelectedTemplateId("ai");
    } else if (templates.length > 0) {
      const match = defaultCategory
        ? templates.find((t) => t.category === defaultCategory)
        : templates[0];
      if (match) {
        applyTemplate(match);
        setSelectedTemplateId(match.id);
      }
    }
    setInitialized(true);
  }

  // Reset when dialog closes
  if (!open && initialized) {
    setInitialized(false);
    requestId.current = crypto.randomUUID();
    setSelectedTemplateId("ai");
    setSubject("");
    setBody("");
    setCurrentLang("fr");
  }

  function applyTemplate(template: EmailTemplate) {
    const variables = getTemplateVariables({ client, deadline, profile });
    setSubject(renderTemplate(template.subject_template, variables));
    setBody(renderTemplate(template.body_template, variables));
  }

  const handleTemplateChange = (templateId: string) => {
    setSelectedTemplateId(templateId);
    if (templateId === "ai" && aiSuggestion) {
      setSubject(aiSuggestion.subject);
      setBody(aiSuggestion.body);
    } else {
      const template = templates.find((t) => t.id === templateId);
      if (template) applyTemplate(template);
    }
  };

  const handleTranslate = async (targetLang: string) => {
    if (targetLang === currentLang || !subject || !body) {
      setCurrentLang(targetLang);
      return;
    }
    setTranslating(true);
    try {
      const { data, error } = await supabase.functions.invoke("translate-email", {
        body: { subject, body, targetLanguage: targetLang },
      });
      if (error) throw new Error(await functionErrorMessage(error));
      if (data.subject) setSubject(data.subject);
      if (data.body) setBody(data.body);
      setCurrentLang(targetLang);
      toast({ title: `Traduit en ${languageOptions.find((l) => l.value === targetLang)?.label}` });
    } catch (err: any) {
      toast({ title: "Échec de la traduction", description: err.message, variant: "destructive" });
    } finally {
      setTranslating(false);
    }
  };

  const recipientEmail = client?.email || aiSuggestion?.clientEmail || "";

  const handleCopy = () => {
    navigator.clipboard.writeText(body);
    toast({ title: "Email copié dans le presse-papiers" });
  };

  const clientId: string | undefined = client?.id ?? deadline?.client_id ?? undefined;
  const templateId = selectedTemplateId === "ai" ? null : selectedTemplateId;
  const sendable = canSend && !!clientId && !!client?.email;
  const unfilled = UNFILLED_FIELD.test(`${subject}\n${body}`);

  const handleSend = () => sendEmail.mutate({ requestId: requestId.current, clientId: clientId!, subject, body, templateId, deadlineId: deadline?.id ?? null, documentRequestId: prepared?.documentRequestId ?? null, statusMonth: prepared?.statusMonth ?? null }, {
    onSuccess: (r) => {
      if (r.status === "failed") {
        requestId.current = crypto.randomUUID();
        toast({ title: "E-mail non envoyé", description: r.error ?? undefined, variant: "destructive" });
        return;
      }
      toast(r.status === "sending"
        ? { title: "Résultat inconnu", description: "Le service e-mail n'a pas répondu. Suivez cet e-mail dans la fiche du client." }
        : { title: "E-mail envoyé", description: `À ${client.email}` });
      onOpenChange(false);
    },
    onError: (e) => toast({ title: "E-mail non envoyé", description: e.message, variant: "destructive" }),
  });

  const handleSendViaMailto = async () => {
    if (!recipientEmail) {
      toast({ title: "Aucun destinataire", variant: "destructive" });
      return;
    }

    const mailtoUrl = `mailto:${recipientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(mailtoUrl, "_blank");

    if (clientId) {
      try {
        await logCorrespondence.mutateAsync({
          client_id: clientId,
          template_id: templateId,
          subject,
          body,
          recipient_email: recipientEmail,
          deadline_id: deadline?.id || null,
          document_request_id: prepared?.documentRequestId ?? null,
          status_month: prepared?.statusMonth ?? null,
        });
      } catch (e) {
        toast({ title: "E-mail non ajouté à l'historique", description: (e as Error).message, variant: "destructive" });
      }
    }

    onOpenChange(false);
  };

  const sortedTemplates = [...templates].sort((a, b) => {
    if (defaultCategory) {
      if (a.category === defaultCategory && b.category !== defaultCategory) return -1;
      if (b.category === defaultCategory && a.category !== defaultCategory) return 1;
    }
    return a.name.localeCompare(b.name);
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Mail className="h-5 w-5" />
            Composer un email
          </DialogTitle>
          <DialogDescription>
            {prepared ? "Vérifiez le texte et modifiez-le si nécessaire, puis envoyez." : "Choisissez un modèle ou utilisez la suggestion IA, puis modifiez et envoyez."}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {prepared?.notice && <p className="rounded-md border border-amber-500 p-3 text-sm">{prepared.notice}</p>}
          {/* Template picker + language */}
          {!prepared && <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2 space-y-2">
              <Label>Modèle</Label>
              <Select value={selectedTemplateId} onValueChange={handleTemplateChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Sélectionner un modèle…" />
                </SelectTrigger>
                <SelectContent>
                  {aiSuggestion && (
                    <SelectItem value="ai">
                      ✨ Suggestion générée par IA
                    </SelectItem>
                  )}
                  {sortedTemplates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      <span className="flex items-center gap-2">
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        {t.name}
                        <Badge variant="outline" className="text-[10px] ml-1">
                          {categoryLabels[t.category] || t.category}
                        </Badge>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-1">
                <Languages className="h-3.5 w-3.5" /> Langue
              </Label>
              <Select value={currentLang} onValueChange={handleTranslate} disabled={translating}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {languageOptions.map((l) => (
                    <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>}

          {translating && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Traduction en cours…
            </div>
          )}

          {/* Recipient */}
          <div className="space-y-2">
            <Label htmlFor="mail-to">Destinataire</Label>
            <Input id="mail-to" value={recipientEmail} disabled className="font-mono text-sm" />
          </div>

          {/* Subject */}
          <div className="space-y-2">
            <Label htmlFor="mail-subject">Objet</Label>
            <Input id="mail-subject" maxLength={200} value={subject} onChange={(e) => setSubject(e.target.value)} className="text-sm" />
          </div>

          {/* Body */}
          <div className="space-y-2">
            <Label htmlFor="mail-body">Corps du message</Label>
            <Textarea id="mail-body" value={body} onChange={(e) => setBody(e.target.value)} rows={10} className="font-mono text-sm" />
          </div>
        </div>

        {sendable && unfilled && <p className="text-sm text-destructive">Complétez les champs entre accolades, par exemple {"{{deadline_title}}"}, avant d'envoyer.</p>}
        <DialogFooter className="gap-2 sm:flex-wrap sm:space-x-0">
          <Button variant="outline" onClick={handleCopy} className="gap-2">
            <Copy className="h-4 w-4" /> Copier
          </Button>
          <Button variant={sendable ? "outline" : "default"} onClick={handleSendViaMailto} className="gap-2" disabled={!recipientEmail || sendEmail.isPending}>
            <ExternalLink className="h-4 w-4" /> Ouvrir dans ma messagerie
          </Button>
          {sendable && (
            <Button onClick={handleSend} className="gap-2" disabled={sendEmail.isPending || translating || unfilled || !subject.trim() || !body.trim()}>
              {sendEmail.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />} Envoyer
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
