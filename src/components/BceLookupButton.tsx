import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Badge } from "@/components/ui/badge";
import { Search, ChevronDown, Loader2, ExternalLink } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";
import { functionErrorMessage } from "@/lib/functionError";

interface BceLookupButtonProps {
  onExtracted: (data: Record<string, string>) => void;
  initialNumber?: string;
}

const FIELD_LABELS: Record<string, string> = {
  company_name: "Nom",
  company_number: "N° entreprise",
  vat_number: "N° TVA",
  address: "Adresse",
  postal_code: "Code postal",
  city: "Ville",
  country: "Pays",
  legal_form: "Forme juridique",
  client_type: "Type",
  nace_codes: "Codes NACE",
  status: "Statut",
  start_date: "Date de début",
};

export default function BceLookupButton({ onExtracted, initialNumber = "" }: BceLookupButtonProps) {
  const [open, setOpen] = useState(false);
  const [number, setNumber] = useState(initialNumber);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<Record<string, string> | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const { toast } = useToast();

  const handleLookup = async () => {
    const cleaned = number.replace(/[\.\s-]/g, "");
    if (!cleaned || cleaned.length < 9) {
      toast({ title: "Numéro invalide", description: "Entrez un numéro d'entreprise belge valide (10 chiffres).", variant: "destructive" });
      return;
    }

    setLoading(true);
    setResult(null);
    setSourceUrl(null);

    try {
      const { data, error } = await supabase.functions.invoke("bce-lookup", {
        body: { enterprise_number: number.trim() },
      });

      if (error) throw new Error(await functionErrorMessage(error));
      if (data?.error) throw new Error(data.error);

      const fields = data.extracted as Record<string, string>;
      const nonEmpty = Object.fromEntries(
        Object.entries(fields).filter(([, v]) => v !== undefined && v !== null && v !== "")
      );

      setResult(nonEmpty);
      setSourceUrl(data.source_url || null);
      onExtracted(nonEmpty);
      toast({ title: "Données BCE importées", description: `${Object.keys(nonEmpty).length} champs auto-remplis.` });
    } catch (err: any) {
      toast({ title: "Recherche BCE échouée", description: err.message, variant: "destructive" });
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
              <Search className="h-5 w-5 text-primary" />
              <div>
                <CardTitle className="text-base">Recherche BCE / KBO</CardTitle>
                <CardDescription className="text-xs">
                  Rechercher une entreprise belge par numéro dans la Banque-Carrefour des Entreprises
                </CardDescription>
              </div>
            </div>
            <ChevronDown className={`h-4 w-4 text-muted-foreground transition-transform ${open ? "rotate-180" : ""}`} />
          </CardHeader>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <CardContent className="space-y-3 pt-0">
            <div className="flex gap-2">
              <div className="flex-1 space-y-1">
                <Label className="text-xs">Numéro d'entreprise (KBO/BCE)</Label>
                <Input
                  placeholder="0123.456.789"
                  value={number}
                  onChange={(e) => setNumber(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleLookup()}
                />
              </div>
              <div className="flex items-end">
                <Button onClick={handleLookup} disabled={loading || !number.trim()} size="sm" className="gap-2">
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  {loading ? "Recherche…" : "Chercher"}
                </Button>
              </div>
            </div>

            {result && Object.keys(result).length > 0 && (
              <div className="space-y-2">
                <div className="flex flex-wrap gap-1.5">
                  {Object.entries(result).map(([key, val]) => (
                    <Badge key={key} variant="secondary" className="text-xs">
                      {FIELD_LABELS[key] || key}: {String(val).substring(0, 40)}
                    </Badge>
                  ))}
                </div>
                {sourceUrl && (
                  <a
                    href={sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <ExternalLink className="h-3 w-3" /> Voir sur BCE Public Search
                  </a>
                )}
              </div>
            )}
          </CardContent>
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}
