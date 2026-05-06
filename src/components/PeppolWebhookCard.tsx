import { useState } from "react";
import { Copy, Check, Send, Loader2, Webhook } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useToast } from "@/hooks/use-toast";
import { supabase } from "@/integrations/supabase/client";

const PROJECT_ID = import.meta.env.VITE_SUPABASE_PROJECT_ID;
const WEBHOOK_URL = `https://${PROJECT_ID}.functions.supabase.co/peppol-webhook`;

export function PeppolWebhookCard() {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);
  const [testing, setTesting] = useState(false);

  const copy = async () => {
    await navigator.clipboard.writeText(WEBHOOK_URL);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      // Find any recent transmission for the user to target
      const { data: tx } = await supabase
        .from("peppol_transmissions" as any)
        .select("message_id, invoice_id")
        .not("message_id", "is", null)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!tx) {
        toast({
          title: "Aucune transmission à tester",
          description: "Envoyez d'abord une facture via PEPPOL pour générer un message ID.",
          variant: "destructive",
        });
        return;
      }

      const res = await fetch(WEBHOOK_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message_id: (tx as any).message_id,
          event: "delivered",
          received_at: new Date().toISOString(),
          raw: { source: "settings-test" },
        }),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        toast({
          title: `Test échoué (${res.status})`,
          description: json.error || json.reason || "Erreur inconnue",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Webhook reçu et réconcilié",
          description: `Transmission ${json.transmission_id} → ${json.new_status}`,
        });
      }
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Webhook className="h-4 w-4" />
          Webhook PEPPOL
        </CardTitle>
        <CardDescription>
          URL à fournir à votre Access Point pour recevoir les notifications de livraison (MLR).
          Le statut des factures sera réconcilié automatiquement.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="space-y-1.5">
          <Label className="text-xs text-muted-foreground">URL du webhook</Label>
          <div className="flex gap-2">
            <Input value={WEBHOOK_URL} readOnly className="font-mono text-xs" />
            <Button variant="outline" size="icon" onClick={copy} title="Copier">
              {copied ? <Check className="h-4 w-4 text-primary" /> : <Copy className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        <div className="text-xs text-muted-foreground space-y-1">
          <p>
            <Badge variant="secondary" className="mr-1.5">POST</Badge>
            Body JSON :{" "}
            <code className="text-[10px]">
              {`{ message_id, event: "delivered"|"accepted"|"rejected"|"error", error_message?, received_at?, raw? }`}
            </code>
          </p>
          <p>
            Authentification : header <code>x-peppol-signature</code> (HMAC-SHA256 hex du body avec
            le secret <code>PEPPOL_WEBHOOK_SECRET</code>) ou <code>x-peppol-token</code> (secret
            brut).
          </p>
        </div>

        <Button onClick={sendTest} disabled={testing} variant="outline" size="sm">
          {testing ? (
            <Loader2 className="h-4 w-4 animate-spin mr-2" />
          ) : (
            <Send className="h-4 w-4 mr-2" />
          )}
          Tester le webhook (delivered)
        </Button>
      </CardContent>
    </Card>
  );
}
