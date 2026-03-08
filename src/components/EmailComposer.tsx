import { useState } from "react";
import { useEmailTemplates, renderTemplate, getTemplateVariables, useLogCorrespondence } from "@/hooks/useEmailTemplates";
import type { EmailTemplate } from "@/hooks/useEmailTemplates";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { Copy, Mail, FileText } from "lucide-react";

const categoryLabels: Record<string, string> = {
  vat_return: "VAT Return",
  documents_request: "Documents Request",
  payment_reminder: "Payment Reminder",
  annual_accounts: "Annual Accounts",
  corporate_tax: "Corporate Tax",
  income_tax: "Income Tax",
  general: "General",
};

interface EmailComposerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: any;
  deadline?: any;
  profile?: any;
  /** Pre-selected category to filter templates */
  defaultCategory?: string;
  /** Pre-filled AI suggestion (from PDF analysis) */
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
}: EmailComposerProps) {
  const { data: templates = [] } = useEmailTemplates();
  const logCorrespondence = useLogCorrespondence();
  const { toast } = useToast();

  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("ai");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [initialized, setInitialized] = useState(false);

  // Initialize with AI suggestion or first matching template
  if (open && !initialized) {
    if (aiSuggestion) {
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
    setSelectedTemplateId("ai");
    setSubject("");
    setBody("");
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

  const recipientEmail = client?.email || aiSuggestion?.clientEmail || "";

  const handleCopy = () => {
    navigator.clipboard.writeText(body);
    toast({ title: "Email copied to clipboard" });
  };

  const handleSendViaMailto = async () => {
    if (!recipientEmail) {
      toast({ title: "No recipient email", variant: "destructive" });
      return;
    }

    const mailtoUrl = `mailto:${recipientEmail}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    window.open(mailtoUrl, "_blank");

    // Log correspondence
    if (client?.id) {
      try {
        await logCorrespondence.mutateAsync({
          client_id: client.id,
          template_id: selectedTemplateId === "ai" ? null : selectedTemplateId,
          subject,
          body,
          recipient_email: recipientEmail,
          deadline_id: deadline?.id || null,
        });
      } catch {
        // Non-critical — don't block the user
      }
    }

    onOpenChange(false);
  };

  // Filter and sort templates: show matching category first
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
            Email Composer
          </DialogTitle>
          <DialogDescription>
            Choose a template or use the AI suggestion, then edit and send.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Template picker */}
          <div className="space-y-2">
            <Label>Template</Label>
            <Select value={selectedTemplateId} onValueChange={handleTemplateChange}>
              <SelectTrigger>
                <SelectValue placeholder="Select a template…" />
              </SelectTrigger>
              <SelectContent>
                {aiSuggestion && (
                  <SelectItem value="ai">
                    ✨ AI-generated suggestion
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

          {/* Recipient */}
          <div className="space-y-2">
            <Label>To</Label>
            <Input value={recipientEmail} disabled className="font-mono text-sm" />
          </div>

          {/* Subject */}
          <div className="space-y-2">
            <Label>Subject</Label>
            <Input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="text-sm"
            />
          </div>

          {/* Body */}
          <div className="space-y-2">
            <Label>Email body</Label>
            <Textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={10}
              className="font-mono text-sm"
            />
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={handleCopy} className="gap-2">
            <Copy className="h-4 w-4" /> Copy
          </Button>
          <Button onClick={handleSendViaMailto} className="gap-2" disabled={!recipientEmail}>
            <Mail className="h-4 w-4" /> Open in email client
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
