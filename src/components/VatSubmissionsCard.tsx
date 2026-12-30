import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { formatOgm } from "@/lib/vat/ogm";

const eur = (n: number) => new Intl.NumberFormat("fr-BE", { style: "currency", currency: "EUR" }).format(n || 0);

export default function VatSubmissionsCard({ clientId }: { clientId: string }) {
  const { data = [], isLoading, error } = useQuery({
    queryKey: ["vat_submissions", clientId],
    queryFn: async () => {
      const { data, error } = await supabase.from("vat_submissions")
        .select("id, kind, amount_due, period, case_71, case_72, ogm, payment_due_date, source_format, email_sent_at, language")
        .eq("client_id", clientId).order("created_at", { ascending: false });
      if (error) throw error;
      return data;
    },
  });
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Déclarations TVA et versements anticipés</CardTitle></CardHeader>
      <CardContent>
        {isLoading ? <p className="text-sm text-muted-foreground">Chargement…</p>
          : error ? <p className="text-sm text-destructive">Impossible de charger l'historique.</p>
          : data.length === 0 ? <p className="text-sm text-muted-foreground">Aucune déclaration pour l'instant.</p>
          : (
            <ul className="divide-y">
              {data.map((v) => (
                <li key={v.id} className="py-2 flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-medium min-w-32">{v.period}</span>
                  {v.kind === "va" ? <Badge variant="secondary">VA {eur(Number(v.amount_due))}</Badge> : Number(v.case_71) > 0 ? <Badge variant="destructive">À payer {eur(Number(v.case_71))}</Badge>
                    : Number(v.case_72) > 0 ? <Badge>À récupérer {eur(Number(v.case_72))}</Badge>
                    : <Badge variant="outline">Zéro</Badge>}
                  {v.payment_due_date && <span className="text-muted-foreground">échéance {v.payment_due_date}</span>}
                  {v.ogm && <span className="font-mono text-xs">{formatOgm(v.ogm)}</span>}
                  <Badge variant="outline">{v.source_format.toUpperCase()} · {v.language.toUpperCase()}</Badge>
                  <span className="text-xs text-muted-foreground ml-auto">{v.email_sent_at ? `envoyé le ${new Date(v.email_sent_at).toLocaleDateString("fr-BE")}` : "e-mail pas encore envoyé"}</span>
                </li>
              ))}
            </ul>
          )}
      </CardContent>
    </Card>
  );
}
