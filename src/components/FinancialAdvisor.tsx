import { useState, useRef } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Lock, Sparkles, Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

interface FinancialAdvisorProps {
  financialData: {
    totalRevenue: number;
    totalExpenses: number;
    totalCost: number;
    margin: number;
    recoveryRate: number;
    expensesByCategory: Record<string, number>;
    monthlyRevenue: { month: string; revenue: number; expenses: number }[];
  };
}

export default function FinancialAdvisor({ financialData }: FinancialAdvisorProps) {
  const [advice, setAdvice] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const abortRef = useRef<AbortController | null>(null);

  const requestAdvice = async () => {
    setLoading(true);
    setAdvice("");

    try {
      abortRef.current = new AbortController();

      const response = await supabase.functions.invoke("financial-advisor", {
        body: { financialData },
      });

      if (response.error) throw response.error;

      const text = typeof response.data === "string" ? response.data : response.data?.advice || JSON.stringify(response.data);
      setAdvice(text);
    } catch (err: any) {
      if (err?.name === "AbortError") return;
      const msg = err?.message || "Erreur inconnue";
      if (msg.includes("429")) {
        toast({ title: "Limite atteinte", description: "Trop de requêtes. Réessayez dans quelques instants.", variant: "destructive" });
      } else if (msg.includes("402")) {
        toast({ title: "Crédits insuffisants", description: "Veuillez recharger vos crédits IA.", variant: "destructive" });
      } else {
        toast({ title: "Erreur IA", description: msg, variant: "destructive" });
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <Card className="border-primary/20 bg-gradient-to-br from-card to-accent/5">
      <CardHeader>
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          Conseiller Financier IA
          <Badge variant="secondary" className="gap-1 text-xs ml-auto">
            <Lock className="h-3 w-3" /> Premium
          </Badge>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          L'IA analyse vos revenus, dépenses et marges pour vous donner des conseils personnalisés
          d'optimisation de trésorerie, rentabilité et gestion fiscale.
        </p>

        {!advice && !loading && (
          <Button onClick={requestAdvice} className="gap-2">
            <Sparkles className="h-4 w-4" /> Demander un conseil IA
          </Button>
        )}

        {loading && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Analyse en cours…
          </div>
        )}

        {advice && (
          <div className="rounded-lg bg-muted/50 p-4 text-sm leading-relaxed whitespace-pre-wrap">
            {advice}
          </div>
        )}

        {advice && !loading && (
          <Button variant="outline" size="sm" onClick={requestAdvice} className="gap-2">
            <Sparkles className="h-4 w-4" /> Nouvelle analyse
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
