import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  Users,
  Receipt,
  CalendarClock,
  Timer,
  ShieldCheck,
  BrainCircuit,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import nexusflowLogo from "@/assets/nexusflow-logo.png";

const features = [
  {
    icon: Users,
    title: "Gestion des clients",
    description: "Centralisez vos dossiers clients, contacts, mandats et notes en un seul endroit.",
  },
  {
    icon: Receipt,
    title: "Facturation & e‑invoicing",
    description: "Créez des factures UBL 2.1, générez des PDF et suivez les paiements facilement.",
  },
  {
    icon: CalendarClock,
    title: "Deadlines fiscales",
    description: "Ne manquez plus aucune échéance TVA, IPP ou ISOC grâce aux rappels automatiques.",
  },
  {
    icon: Timer,
    title: "Time tracking",
    description: "Enregistrez vos heures par client et mandat pour une facturation précise.",
  },
  {
    icon: ShieldCheck,
    title: "Compliance AML/KYC",
    description: "Évaluations anti-blanchiment, registre UBO et documents KYC intégrés.",
  },
  {
    icon: BrainCircuit,
    title: "Conseiller IA",
    description: "Obtenez des conseils fiscaux belges personnalisés grâce à l'intelligence artificielle.",
  },
];

const testimonials = [
  {
    name: "Sophie Dupont",
    role: "Expert-comptable, Bruxelles",
    initials: "SD",
    quote: "NexusFlow a transformé notre façon de gérer les deadlines fiscales. Nous n'avons plus jamais manqué une échéance depuis.",
  },
  {
    name: "Marc Janssens",
    role: "Comptable indépendant, Anvers",
    initials: "MJ",
    quote: "La facturation avec e‑invoicing UBL m'a fait gagner des heures chaque semaine. Interface claire et intuitive.",
  },
  {
    name: "Isabelle Leroy",
    role: "Associée, Cabinet Leroy & Partners",
    initials: "IL",
    quote: "Le module compliance AML/KYC nous assure une conformité totale avec la réglementation belge. Indispensable.",
  },
];

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Navbar */}
      <header className="sticky top-0 z-50 border-b bg-card/80 backdrop-blur-md">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-6 py-3">
          <Link to="/" className="flex items-center gap-2">
            <img src={nexusflowLogo} alt="NexusFlow" className="h-10 w-10 rounded-lg object-contain" />
            <span className="text-xl font-bold text-foreground">NexusFlow</span>
          </Link>
          <div className="hidden items-center gap-6 md:flex">
            <a href="#features" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              Fonctionnalités
            </a>
            <a href="#testimonials" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              Témoignages
            </a>
            <Link to="/about" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              À propos
            </Link>
            <Link to="/pricing" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              Tarifs
            </Link>
            <Link to="/contact" className="text-sm text-muted-foreground transition-colors hover:text-foreground">
              Contact
            </Link>
          </div>
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="sm" asChild>
              <Link to="/login">Connexion</Link>
            </Button>
            <Button size="sm" asChild>
              <Link to="/signup">Essai gratuit</Link>
            </Button>
          </div>
        </nav>
      </header>

      {/* Hero */}
      <section className="relative overflow-hidden py-24 md:py-36">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5" />
        <div className="relative mx-auto max-w-4xl px-6 text-center">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight text-foreground md:text-6xl">
            La plateforme tout‑en‑un
            <br />
            <span className="text-accent">pour cabinets comptables</span>
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground md:text-xl">
            Gérez vos clients, factures, deadlines fiscales et obligations de compliance depuis une seule interface moderne conçue pour le droit comptable belge.
          </p>
          <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button size="lg" asChild className="gap-2 px-8 text-base">
              <Link to="/signup">
                Commencer gratuitement
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="px-8 text-base">
              <Link to="/pricing">Voir les tarifs</Link>
            </Button>
          </div>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-accent" /> Gratuit pour 5 clients
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-accent" /> Aucune carte requise
            </span>
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-accent" /> Conforme RGPD
            </span>
          </div>
        </div>
      </section>

      {/* Features */}
      <section id="features" className="bg-muted/30 py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-16 text-center">
            <h2 className="text-3xl font-bold text-foreground md:text-4xl">
              Tout ce dont votre cabinet a besoin
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Des outils puissants pensés pour les professionnels du chiffre en Belgique.
            </p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => (
              <Card key={f.title} className="group border bg-card transition-shadow hover:shadow-lg">
                <CardContent className="flex flex-col gap-3 p-6">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
                    <f.icon className="h-6 w-6" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">{f.title}</h3>
                  <p className="text-sm leading-relaxed text-muted-foreground">{f.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonials */}
      <section id="testimonials" className="py-24">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-16 text-center">
            <h2 className="text-3xl font-bold text-foreground md:text-4xl">
              Ils nous font confiance
            </h2>
            <p className="mt-4 text-lg text-muted-foreground">
              Des centaines de comptables belges utilisent NexusFlow au quotidien.
            </p>
          </div>
          <div className="grid gap-8 md:grid-cols-3">
            {testimonials.map((t) => (
              <Card key={t.name} className="border bg-card">
                <CardContent className="flex flex-col gap-4 p-6">
                  <p className="flex-1 text-sm italic leading-relaxed text-muted-foreground">
                    "{t.quote}"
                  </p>
                  <div className="flex items-center gap-3">
                    <Avatar className="h-10 w-10">
                      <AvatarFallback className="bg-primary text-primary-foreground text-xs font-semibold">
                        {t.initials}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <p className="text-sm font-medium text-foreground">{t.name}</p>
                      <p className="text-xs text-muted-foreground">{t.role}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* CTA Banner */}
      <section className="bg-primary py-20">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <h2 className="text-3xl font-bold text-primary-foreground md:text-4xl">
            Prêt à moderniser votre cabinet ?
          </h2>
          <p className="mt-4 text-lg text-primary-foreground/80">
            Rejoignez NexusFlow gratuitement et découvrez une nouvelle façon de travailler.
          </p>
          <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button size="lg" variant="secondary" asChild className="gap-2 px-8 text-base">
              <Link to="/signup">
                Créer mon compte
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="border-primary-foreground/30 px-8 text-base text-primary-foreground hover:bg-primary-foreground/10">
              <Link to="/pricing">Comparer les offres</Link>
            </Button>
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="border-t bg-card py-12">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-6 md:flex-row">
          <div className="flex items-center gap-2">
            <img src={nexusflowLogo} alt="NexusFlow" className="h-8 w-8 rounded object-contain" />
            <span className="text-sm font-semibold text-foreground">NexusFlow</span>
          </div>
          <div className="flex gap-6 text-sm text-muted-foreground">
            <Link to="/pricing" className="hover:text-foreground">Tarifs</Link>
            <Link to="/login" className="hover:text-foreground">Connexion</Link>
            <Link to="/signup" className="hover:text-foreground">Inscription</Link>
          </div>
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} NexusFlow. Tous droits réservés.
          </p>
        </div>
      </footer>
    </div>
  );
}
