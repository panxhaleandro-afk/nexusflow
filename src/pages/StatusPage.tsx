import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import { usePageMeta } from "@/hooks/usePageMeta";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle, XCircle, AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ServiceStatus {
  name: string;
  status: "ok" | "degraded" | "down" | "checking";
  detail?: string;
}

export default function StatusPage() {
  usePageMeta({
    title: "Statut des services — NexusFlow",
    description: "Consultez l'état en temps réel des services NexusFlow : base de données, authentification, API.",
  });

  const [services, setServices] = useState<ServiceStatus[]>([
    { name: "Base de données", status: "checking" },
    { name: "Authentification", status: "checking" },
    { name: "API", status: "checking" },
  ]);
  const [lastCheck, setLastCheck] = useState<Date | null>(null);
  const [checking, setChecking] = useState(false);

  const runChecks = async () => {
    setChecking(true);
    const results: ServiceStatus[] = [];

    // DB check
    try {
      const { error } = await supabase.from("profiles").select("id", { count: "exact", head: true });
      results.push({ name: "Base de données", status: error ? "down" : "ok", detail: error?.message });
    } catch {
      results.push({ name: "Base de données", status: "down", detail: "Connexion impossible" });
    }

    // Auth check
    try {
      const { error } = await supabase.auth.getSession();
      results.push({ name: "Authentification", status: error ? "degraded" : "ok", detail: error?.message });
    } catch {
      results.push({ name: "Authentification", status: "down", detail: "Service indisponible" });
    }

    // API check: the health address, because the public key may not list the API root
    try {
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/auth/v1/health`, {
        headers: { apikey: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY },
      });
      results.push({ name: "API", status: res.ok ? "ok" : "degraded", detail: res.ok ? undefined : `HTTP ${res.status}` });
    } catch {
      results.push({ name: "API", status: "down", detail: "Connexion impossible" });
    }

    setServices(results);
    setLastCheck(new Date());
    setChecking(false);
  };

  useEffect(() => { runChecks(); }, []);

  const allOk = services.every((s) => s.status === "ok");

  const statusIcon = (s: ServiceStatus["status"]) => {
    if (s === "ok") return <CheckCircle className="h-5 w-5 text-green-500" />;
    if (s === "degraded") return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
    if (s === "down") return <XCircle className="h-5 w-5 text-destructive" />;
    return <RefreshCw className="h-5 w-5 animate-spin text-muted-foreground" />;
  };

  const statusBadge = (s: ServiceStatus["status"]) => {
    if (s === "ok") return <Badge className="bg-green-100 text-green-800 border-green-300">Opérationnel</Badge>;
    if (s === "degraded") return <Badge className="bg-yellow-100 text-yellow-800 border-yellow-300">Dégradé</Badge>;
    if (s === "down") return <Badge variant="destructive">Indisponible</Badge>;
    return <Badge variant="secondary">Vérification…</Badge>;
  };

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="text-3xl font-bold text-foreground">Statut des services</h1>
        <p className="mt-2 text-muted-foreground">
          État en temps réel de la plateforme NexusFlow.
        </p>

        {/* Global status */}
        <Card className="mt-8">
          <CardContent className="flex items-center gap-3 py-6">
            {allOk && !checking ? (
              <>
                <CheckCircle className="h-8 w-8 text-green-500" />
                <span className="text-lg font-semibold text-foreground">Tous les systèmes sont opérationnels</span>
              </>
            ) : checking ? (
              <>
                <RefreshCw className="h-8 w-8 animate-spin text-muted-foreground" />
                <span className="text-lg font-semibold text-muted-foreground">Vérification en cours…</span>
              </>
            ) : (
              <>
                <AlertTriangle className="h-8 w-8 text-yellow-500" />
                <span className="text-lg font-semibold text-foreground">Certains services rencontrent des problèmes</span>
              </>
            )}
          </CardContent>
        </Card>

        {/* Per-service status */}
        <Card className="mt-6">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-lg">Détail des services</CardTitle>
            <Button variant="outline" size="sm" onClick={runChecks} disabled={checking}>
              <RefreshCw className={`mr-2 h-4 w-4 ${checking ? "animate-spin" : ""}`} />
              Actualiser
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {services.map((svc) => (
              <div key={svc.name} className="flex items-center justify-between rounded-lg border p-4">
                <div className="flex items-center gap-3">
                  {statusIcon(svc.status)}
                  <div>
                    <p className="font-medium text-foreground">{svc.name}</p>
                    {svc.detail && <p className="text-xs text-muted-foreground">{svc.detail}</p>}
                  </div>
                </div>
                {statusBadge(svc.status)}
              </div>
            ))}
          </CardContent>
        </Card>

        {lastCheck && (
          <p className="mt-4 text-xs text-muted-foreground">
            Dernière vérification : {lastCheck.toLocaleTimeString("fr-BE")}
          </p>
        )}

        {/* Support */}
        <Card className="mt-8">
          <CardHeader>
            <CardTitle className="text-lg">Besoin d'aide ?</CardTitle>
          </CardHeader>
          <CardContent className="text-sm text-muted-foreground space-y-2">
            <p>Si vous rencontrez un problème, contactez-nous via la <a href="/contact" className="text-primary underline">page de contact</a>.</p>
            <p>Temps de réponse cible : &lt; 4 h (jours ouvrables).</p>
          </CardContent>
        </Card>
      </main>
      <PublicFooter />
    </div>
  );
}
