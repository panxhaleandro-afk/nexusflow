import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { History, CheckCircle2, XCircle } from "lucide-react";

export default function PeppolHistoryCard({ clientId }: { clientId: string }) {
  const { data: rows = [], isLoading } = useQuery({
    queryKey: ["peppol_history", clientId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("peppol_lookup_history")
        .select("id, capable, participant_id, document_types, error, source, created_at")
        .eq("client_id", clientId)
        .order("created_at", { ascending: false })
        .limit(20);
      if (error) throw error;
      return data ?? [];
    },
  });

  if (isLoading || rows.length === 0) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <History className="h-4 w-4" />
          Historique PEPPOL ({rows.length})
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="space-y-2 text-sm">
          {rows.map((r: any) => (
            <li key={r.id} className="flex items-start gap-3 border-b border-border/50 pb-2 last:border-0">
              {r.capable ? (
                <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : (
                <XCircle className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
              )}
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium">
                    {r.capable ? "Capable" : "Non capable"}
                    {Array.isArray(r.document_types) && r.document_types.length > 0 && (
                      <span className="text-muted-foreground font-normal"> · {r.document_types.length} type(s)</span>
                    )}
                  </span>
                  <span className="text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(r.created_at).toLocaleString("fr-BE", { dateStyle: "short", timeStyle: "short" })}
                    <span className="ml-1 opacity-70">· {r.source}</span>
                  </span>
                </div>
                {r.error && <div className="text-xs text-destructive truncate">{r.error}</div>}
              </div>
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  );
}
