import { useEffect, useMemo, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useKycDocuments, useAddKycDocument } from "@/hooks/useKycDocuments";
import { Input } from "@/components/ui/input";
import { CheckCircle2, Upload } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useToast } from "@/hooks/use-toast";
import {
  AML_QUESTIONS, AmlAnswers, computeScore, riskLevelFor, nextReviewDate, REQUIRED_DOCUMENTS,
  needsPartnerApproval, ReviewYears, RiskLevel, missingDocuments, KYC_TYPE_LABELS,
} from "@/lib/compliance/riskScore";

export const RISK_LABEL: Record<RiskLevel, string> = { low: "Faible", medium: "Moyen", high: "Élevé" };

type Props = {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  client: { id: string; name: string; ownerId: string } | null;
  prefill: AmlAnswers;
  reviewYears: ReviewYears;
  canApprove: boolean;
};

export function AmlAssessmentDialog({ open, onOpenChange, client, prefill, reviewYears, canApprove }: Props) {
  const { user } = useAuth();
  const { toast } = useToast();
  const qc = useQueryClient();
  const [answers, setAnswers] = useState<AmlAnswers>({});
  const [notes, setNotes] = useState("");

  useEffect(() => { if (open) { setAnswers(prefill); setNotes(""); } }, [open, prefill]);

  const complete = AML_QUESTIONS.every((q) => answers[q.key] !== undefined);
  const level = riskLevelFor(answers);
  const score = computeScore(answers);
  const { data: kycDocs = [] } = useKycDocuments(open ? client?.id : undefined);
  const addKyc = useAddKycDocument();
  const [expiry, setExpiry] = useState<Record<string, string>>({});
  const missing = missingDocuments(level, kycDocs.map((d: any) => d.document_type));
  const upload = async (type: string, file: File | undefined) => {
    if (!file || !client) return;
    try {
      await addKyc.mutateAsync({ clientId: client.id, documentType: type, file, expiryDate: expiry[type] || undefined,
        notes: `Ajouté via l'évaluation AML du ${new Date().toLocaleDateString("fr-BE")}` });
      qc.invalidateQueries({ queryKey: ["compliance_overview"] });
      toast({ title: "Pièce ajoutée au dossier", description: KYC_TYPE_LABELS[type] ?? type });
    } catch (e: any) {
      toast({ title: "Échec du téléversement", description: e.message, variant: "destructive" });
    }
  };
  const next = useMemo(() => nextReviewDate(new Date(), level, reviewYears), [level, reviewYears]);

  const save = useMutation({
    mutationFn: async () => {
      if (!client || !user) return;
      const today = new Date().toISOString().slice(0, 10);
      const approved = !needsPartnerApproval(level) || canApprove;
      const { error } = await supabase.from("aml_assessments").insert({
        client_id: client.id,
        created_by: client.ownerId,
        assessment_date: today,
        answers,
        score,
        overall_risk: level,
        next_review_date: next,
        pep_status: !!answers.pep,
        high_risk_country: !!answers.high_risk_country,
        complex_structure: !!answers.complex_structure,
        cash_intensive: !!answers.cash_intensive,
        assessor_notes: notes || null,
        approved_by: approved ? user.id : null,
        approved_at: approved ? new Date().toISOString() : null,
      });
      if (error) throw error;
      const { data: existing } = await supabase.from("client_compliance").select("id").eq("client_id", client.id).maybeSingle();
      const patch = { aml_risk: level, next_review_date: next, pep_status: !!answers.pep };
      const res = existing
        ? await supabase.from("client_compliance").update(patch).eq("id", existing.id)
        : await supabase.from("client_compliance").insert({ ...patch, client_id: client.id, created_by: client.ownerId });
      if (res.error) throw res.error;
      return approved;
    },
    onSuccess: (approved) => {
      qc.invalidateQueries({ queryKey: ["compliance_overview"] });
      qc.invalidateQueries({ queryKey: ["aml_assessments"] });
      toast({
        title: "Évaluation enregistrée",
        description: approved ? `Risque ${RISK_LABEL[level]} — prochaine revue le ${new Date(next).toLocaleDateString("fr-BE")}` : "Risque élevé : en attente de validation par un associé.",
      });
      onOpenChange(false);
    },
    onError: (e: any) => toast({ title: "Erreur", description: e.message, variant: "destructive" }),
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Évaluation AML — {client?.name}</DialogTitle>
          <DialogDescription>Approche par les risques (loi du 18/09/2017). Les réponses connues sont préremplies.</DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          {AML_QUESTIONS.map((q) => (
            <div key={q.key} className="flex items-center justify-between gap-4 border-b pb-2">
              <Label className="font-normal">{q.label}</Label>
              <RadioGroup
                className="flex gap-3 shrink-0"
                value={answers[q.key] === undefined ? "" : answers[q.key] ? "yes" : "no"}
                onValueChange={(v) => setAnswers((a) => ({ ...a, [q.key]: v === "yes" }))}
                aria-label={q.label}
              >
                <div className="flex items-center gap-1"><RadioGroupItem value="yes" id={`${q.key}-y`} /><Label htmlFor={`${q.key}-y`}>Oui</Label></div>
                <div className="flex items-center gap-1"><RadioGroupItem value="no" id={`${q.key}-n`} /><Label htmlFor={`${q.key}-n`}>Non</Label></div>
              </RadioGroup>
            </div>
          ))}
          <div className="rounded-md bg-muted p-3 space-y-2">
            <div className="flex items-center gap-2">
              <span>Résultat :</span>
              <Badge variant={level === "high" ? "destructive" : level === "medium" ? "default" : "secondary"}>Risque {RISK_LABEL[level]}</Badge>
              <span className="text-sm text-muted-foreground">score {score} — prochaine revue {new Date(next).toLocaleDateString("fr-BE")}</span>
            </div>
            {level === "high" && <div className="text-sm">Vigilance renforcée obligatoire.</div>}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium">Pièces KYC requises</p>
            {REQUIRED_DOCUMENTS[level].map((d) => {
              const isMissing = missing.some((m) => m.type === d.type);
              return (
                <div key={d.type} className="flex flex-wrap items-center gap-2 border rounded-md p-2">
                  <span className="flex-1 min-w-[180px] text-sm flex items-center gap-1">
                    {!isMissing && <CheckCircle2 className="h-4 w-4 text-primary" />}{d.label}
                    {!isMissing && <span className="text-muted-foreground">(au dossier)</span>}
                  </span>
                  <Input type="date" aria-label={`Expiration ${d.label}`} className="w-40"
                    value={expiry[d.type] ?? ""} onChange={(e) => setExpiry((x) => ({ ...x, [d.type]: e.target.value }))} />
                  <Label className="cursor-pointer inline-flex items-center gap-1 text-sm border rounded-md px-3 h-10">
                    <Upload className="h-4 w-4" />{isMissing ? "Téléverser" : "Ajouter"}
                    <input type="file" className="sr-only" aria-label={`Téléverser ${d.label}`} disabled={addKyc.isPending}
                      onChange={(e) => { upload(d.type, e.target.files?.[0]); e.target.value = ""; }} />
                  </Label>
                </div>
              );
            })}
            {needsPartnerApproval(level) && !canApprove && (
              <div className="text-sm text-destructive">Un associé devra valider cette évaluation.</div>
            )}
          </div>
          <Textarea placeholder="Notes de l'évaluateur (optionnel)" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Annuler</Button>
          <Button onClick={() => save.mutate()} disabled={!complete || save.isPending}>Enregistrer l'évaluation</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
