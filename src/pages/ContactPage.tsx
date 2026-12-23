import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { Mail, Phone, MapPin } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { contactSchema, useClientRateLimit } from "@/lib/validation";
import PublicFooter from "@/components/PublicFooter";
import PublicNavbar from "@/components/PublicNavbar";
import { usePageMeta } from "@/hooks/usePageMeta";

export default function ContactPage() {
  usePageMeta({ title: "Contact — NexusFlow", description: "Contactez l'équipe NexusFlow pour une démo, une question ou un partenariat." });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const { toast } = useToast();
  const canProceed = useClientRateLimit(10000);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    const result = contactSchema.safeParse({ name, email, message });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach((err) => {
        if (err.path[0]) fieldErrors[String(err.path[0])] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    if (!canProceed()) {
      toast({ title: "Trop rapide", description: "Veuillez patienter 10 secondes avant de réessayer.", variant: "destructive" });
      return;
    }

    setSending(true);
    try {
      const { error } = await supabase
        .from("contact_messages")
        .insert({ name: result.data.name, email: result.data.email, message: result.data.message });
      if (error) throw error;
      toast({ title: "Message envoyé", description: "Nous vous répondrons dans les plus brefs délais." });
      setName("");
      setEmail("");
      setMessage("");
    } catch {
      toast({ title: "Erreur", description: "Impossible d'envoyer le message. Réessayez.", variant: "destructive" });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicNavbar />

      <section className="relative overflow-hidden py-20 md:py-28">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5" />
        <div className="relative mx-auto max-w-4xl px-6 text-center">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
            Contactez-<span className="text-accent">nous</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            Une question, une suggestion ou besoin d'une démo personnalisée ? Notre équipe est à votre disposition.
          </p>
        </div>
      </section>

      <section className="py-16">
        <div className="mx-auto grid max-w-6xl gap-12 px-6 lg:grid-cols-2">
          <Card className="border bg-card">
            <CardContent className="p-8">
              <h2 className="mb-6 text-2xl font-bold text-foreground">Envoyez-nous un message</h2>
              <form onSubmit={handleSubmit} className="space-y-5" noValidate>
                <div className="space-y-2">
                  <Label htmlFor="contact-name">Nom complet</Label>
                  <Input id="contact-name" placeholder="Jan Peeters" value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} aria-invalid={!!errors.name} />
                  {errors.name && <p className="text-sm text-destructive">{errors.name}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact-email">Email</Label>
                  <Input id="contact-email" type="email" placeholder="vous@exemple.be" value={email} onChange={(e) => setEmail(e.target.value)} required maxLength={255} aria-invalid={!!errors.email} />
                  {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact-message">Message</Label>
                  <Textarea id="contact-message" placeholder="Décrivez votre demande…" rows={5} value={message} onChange={(e) => setMessage(e.target.value)} required maxLength={2000} aria-invalid={!!errors.message} />
                  {errors.message && <p className="text-sm text-destructive">{errors.message}</p>}
                </div>
                <Button type="submit" className="w-full" disabled={sending}>
                  {sending ? "Envoi en cours…" : "Envoyer le message"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <div className="flex flex-col justify-center gap-8">
            <div>
              <h2 className="mb-6 text-2xl font-bold text-foreground">Nos coordonnées</h2>
              <p className="text-muted-foreground leading-relaxed">
                N'hésitez pas à nous contacter par email ou téléphone. Nous répondons généralement sous 24 heures ouvrées.
              </p>
            </div>
            <div className="space-y-6">
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <Mail className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">Email</p>
                  <p className="text-sm text-muted-foreground">info@b-entelechy.eu</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <Phone className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">Téléphone</p>
                  <p className="text-sm text-muted-foreground">+32 2 123 45 67</p>
                </div>
              </div>
              <div className="flex items-start gap-4">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent/10 text-accent">
                  <MapPin className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">Adresse</p>
                  <p className="text-sm text-muted-foreground">
                    Avenue Louise 65<br />
                    1050 Bruxelles, Belgique
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="flex-1" />
      <PublicFooter />
    </div>
  );
}
