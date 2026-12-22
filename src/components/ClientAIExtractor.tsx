import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Sparkles, ChevronDown, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";

interface ClientAIExtractorProps {
  onExtracted: (data: Record<string, string>) => void;
}

const FIELD_LABELS: Record<string, string> = {
  client_type: "Client type",
  company_name: "Company / Name",
  vat_number: "VAT number",
  company_number: "Company number",
  address: "Address",
  city: "City",
  postal_code: "Postal code",
  country: "Country",
  email: "Email",
  phone: "Phone",
  contact_person: "Contact person",
  date_of_birth: "Date of birth",
  nace_codes: "NACE codes",
  tax_regime: "Tax regime",
  vat_frequency: "VAT frequency",
};

export default function ClientAIExtractor({ onExtracted }: ClientAIExtractorProps) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [extractedFields, setExtractedFields] = useState<Record<string, string> | null>(null);
  const { toast } = useToast();

  const handleExtract = async () => {
    if (!text.trim()) return;
    setLoading(true);
    setExtractedFields(null);

    try {
      const { data, error } = await supabase.functions.invoke("extract-client-info", {
        body: { text: text.trim() },
      });

      if (error) throw new Error(await functionErrorMessage(error));
      if (data?.error) throw new Error(data.error);

      const fields = data.extracted as Record<string, string>;
      // Filter out empty values
      const nonEmpty = Object.fromEntries(
        Object.entries(fields).filter(([, v]) => v !== undefined && v !== null && v !== "")
      );

      setExtractedFields(nonEmpty);
      onExtracted(nonEmpty);
      toast({ title: "Fields extracted", description: `${Object.keys(nonEmpty).length} fields auto-filled.` });
    } catch (err: any) {
      toast({ title: "Extraction failed", description: err.message, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className="border-dashed">
        <CollapsibleTrigger asChild>
          <CardHeader className="cursor-pointer flex flex-row items-center justify-between py-4">
            <div className="flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">AI Auto-fill</CardTitle>
                <CardDescription className="text-xs">
                  Paste unstructured client info and let AI fill the form
                </CardDescription>
              </div>
            </div>
            <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-3 pt-0">
            <Textarea
              placeholder="Paste email signature, BCE/KBO extract, business card text, phone call notes…"
              value={text}
              onChange={(e) => setText(e.target.value)}
              rows={4}
              className="resize-y"
            />
            <Button onClick={handleExtract} disabled={loading || !text.trim()} size="sm" className="gap-2">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {loading ? "Extracting…" : "Extract & fill"}
            </Button>

            {extractedFields && Object.keys(extractedFields).length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Object.entries(extractedFields).map(([key, val]) => (
                  <Badge key={key} variant="secondary" className="text-xs">
                    {FIELD_LABELS[key] || key}: {String(val).substring(0, 30)}
                  </Badge>
                ))}
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
