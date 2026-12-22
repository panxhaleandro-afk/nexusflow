import { useEffect, useState } from "react";
import { Copy, Loader2, Mail } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { type EmailDomainAction, useEmailDomain } from "@/hooks/useClientEmail";
import { dnsRecords } from "@/lib/correspondence";

const STATUS = { pending: "En attente de vérification", verified: "Vérifié", failed: "Échec de la vérification" } as const;

export function EmailSenderSettings() {
  const { toast } = useToast();
  const { query, change } = useEmailDomain();
  const { data, isLoading, error } = query;
  const sender = data?.sender;
  const [domain, setDomain] = useState("");
  const [from, setFrom] = useState("");
  useEffect(() => { if (sender) setFrom(sender.from_email); }, [sender?.from_email]);

  const run = (action: EmailDomainAction, done?: string) => change.mutate(action, {
    onSuccess: (r) => {
      if (r.sentTo) toast({ title: "E-mail de test envoyé", description: `À ${r.sentTo}` });
      else if (action.action === "check" && r.sender?.status !== "verified") toast({ title: "Pas encore vérifié", description: "Un changement DNS peut prendre quelques heures. Réessayez plus tard." });
      else if (done) toast({ title: done });
    },
    onError: (e) => toast({ title: "Action impossible", description: e.message, variant: "destructive" }),
  });
  const copy = (text: string) => navigator.clipboard.writeText(text).then(() => toast({ title: "Copié" }), () => toast({ title: "Copie impossible", variant: "destructive" }));

  if (data && !data.canManage) return null;
  return (
    <Card id="emails">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base"><Mail className="h-4 w-4" /> E-mails aux clients</CardTitle>
        <CardDescription>Vos e-mails partent de l'adresse de votre cabinet. Les réponses arrivent à l'adresse e-mail du profil du cabinet.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {isLoading ? <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" aria-label="Chargement" />
          : error ? <p className="text-sm text-destructive">Réglages indisponibles : {(error as Error).message}</p>
          : !data?.configured ? <p className="text-sm text-muted-foreground">L'envoi depuis l'application n'est pas encore activé. En attendant, les e-mails s'ouvrent dans votre messagerie.</p>
          : !sender ? (
            <form className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); run({ action: "add", domain, from }, "Domaine ajouté"); }}>
              <div className="space-y-1"><Label htmlFor="mail-domain">Domaine</Label><Input id="mail-domain" required placeholder="moncabinet.be" value={domain} onChange={(e) => setDomain(e.target.value)} /></div>
              <div className="space-y-1"><Label htmlFor="mail-from">Adresse d'expédition</Label><Input id="mail-from" type="email" required placeholder="info@moncabinet.be" value={from} onChange={(e) => setFrom(e.target.value)} /></div>
              <Button type="submit" disabled={change.isPending}>Ajouter</Button>
            </form>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-medium">{sender.domain}</span>
                <Badge variant={sender.status === "verified" ? "default" : sender.status === "failed" ? "destructive" : "secondary"}>{STATUS[sender.status]}</Badge>
              </div>
              <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); run({ action: "from", from }, "Adresse enregistrée"); }}>
                <div className="min-w-0 flex-1 space-y-1"><Label htmlFor="mail-from">Adresse d'expédition</Label><Input id="mail-from" type="email" required value={from} onChange={(e) => setFrom(e.target.value)} /></div>
                <Button type="submit" variant="outline" disabled={change.isPending || from === sender.from_email}>Enregistrer</Button>
              </form>
              {sender.status !== "verified" && (
                <div className="space-y-2">
                  <p className="text-sm">Ajoutez ces enregistrements chez le fournisseur de votre domaine, puis cliquez sur Vérifier.</p>
                  <ul className="space-y-2">
                    {dnsRecords(sender.records).map((r, i) => (
                      <li key={i} className="rounded-md border p-3 text-xs">
                        <p className="font-medium">{r.type} · {r.name}{r.priority !== undefined ? ` · priorité ${r.priority}` : ""}</p>
                        <div className="mt-1 flex items-start gap-2">
                          <code className="min-w-0 flex-1 break-all">{r.value}</code>
                          <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" aria-label={`Copier la valeur ${r.type} ${r.name}`} onClick={() => copy(r.value)}><Copy className="h-3.5 w-3.5" /></Button>
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => run({ action: "check" }, "Domaine vérifié")} variant={sender.status === "verified" ? "outline" : "default"} disabled={change.isPending}>
                  {change.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Vérifier
                </Button>
                {sender.status === "verified" && <Button variant="outline" disabled={change.isPending} onClick={() => run({ action: "test" })}>M'envoyer un e-mail de test</Button>}
                <AlertDialog>
                  <AlertDialogTrigger asChild><Button variant="ghost" disabled={change.isPending}>Retirer le domaine</Button></AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>Retirer {sender.domain} ?</AlertDialogTitle>
                      <AlertDialogDescription>L'application ne pourra plus envoyer d'e-mails pour votre cabinet. Pour revenir en arrière, il faudra refaire la vérification.</AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Annuler</AlertDialogCancel>
                      <AlertDialogAction onClick={() => { setDomain(""); setFrom(""); run({ action: "remove" }, "Domaine retiré"); }}>Retirer</AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </>
          )}
      </CardContent>
    </Card>
  );
}
