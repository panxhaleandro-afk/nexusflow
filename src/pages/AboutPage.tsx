import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Target, Heart, Users, ShieldCheck, ArrowRight } from "lucide-react";
import nexusflowLogo from "@/assets/nexusflow-logo.png";
import PublicFooter from "@/components/PublicFooter";
import PublicNavbar from "@/components/PublicNavbar";
import { usePageMeta } from "@/hooks/usePageMeta";

const values = [
  {
    icon: Target,
    title: "Efficacité",
    description: "Nous automatisons les tâches répétitives pour que vous puissiez vous concentrer sur le conseil à vos clients.",
  },
  {
    icon: ShieldCheck,
    title: "Conformité",
    description: "La réglementation belge évolue constamment. Nous veillons à ce que vous restiez toujours en règle.",
  },
  {
    icon: Heart,
    title: "Simplicité",
    description: "Une interface intuitive, sans jargon inutile. Conçue par et pour des professionnels du chiffre.",
  },
  {
    icon: Users,
    title: "Proximité",
    description: "Un support réactif basé en Belgique, qui comprend vos réalités quotidiennes.",
  },
];

const team = [
  { name: "Alexandre Dubois", role: "CEO & Co-fondateur", initials: "AD" },
  { name: "Marie Vandenberghe", role: "CTO & Co-fondatrice", initials: "MV" },
  { name: "Thomas Martens", role: "Lead Developer", initials: "TM" },
  { name: "Camille Lejeune", role: "Customer Success", initials: "CL" },
];

export default function AboutPage() {
  usePageMeta({ title: "À propos — NexusFlow", description: "Découvrez l'histoire, les valeurs et l'équipe derrière NexusFlow, la plateforme pour cabinets comptables belges." });
  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      <PublicNavbar />

      {/* Hero */}
      <section className="relative overflow-hidden py-20 md:py-28">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/5 via-transparent to-accent/5" />
        <div className="relative mx-auto max-w-4xl px-6 text-center">
          <h1 className="text-4xl font-extrabold leading-tight tracking-tight md:text-5xl">
            Notre mission : <span className="text-accent">simplifier</span> la vie des comptables belges
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            NexusFlow est né d'un constat simple : les cabinets comptables belges méritent des outils modernes, conformes et pensés pour leur réalité quotidienne.
          </p>
        </div>
      </section>

      {/* Story */}
      <section className="py-16">
        <div className="mx-auto max-w-3xl px-6">
          <h2 className="text-2xl font-bold text-foreground md:text-3xl">Notre histoire</h2>
          <div className="mt-6 space-y-4 text-muted-foreground leading-relaxed">
            <p>
              Fondé en 2024 à Bruxelles, NexusFlow est le fruit de la collaboration entre des développeurs passionnés et des experts-comptables agréés. Ensemble, nous avons conçu une plateforme qui répond aux vrais besoins du terrain.
            </p>
            <p>
              De la gestion des deadlines TVA aux obligations AML/KYC, en passant par la facturation électronique UBL 2.1, chaque fonctionnalité a été pensée dans le respect du cadre légal belge et européen.
            </p>
          </div>
        </div>
      </section>

      {/* Values */}
      <section className="bg-muted/30 py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold text-foreground">Nos valeurs</h2>
            <p className="mt-3 text-muted-foreground">Ce qui guide chaque décision que nous prenons.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {values.map((v) => (
              <Card key={v.title} className="border bg-card">
                <CardContent className="flex flex-col items-center gap-3 p-6 text-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent/10 text-accent">
                    <v.icon className="h-6 w-6" />
                  </div>
                  <h3 className="text-lg font-semibold text-foreground">{v.title}</h3>
                  <p className="text-sm text-muted-foreground">{v.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="py-20">
        <div className="mx-auto max-w-6xl px-6">
          <div className="mb-12 text-center">
            <h2 className="text-3xl font-bold text-foreground">L'équipe</h2>
            <p className="mt-3 text-muted-foreground">Des passionnés au service de votre cabinet.</p>
          </div>
          <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
            {team.map((m) => (
              <div key={m.name} className="flex flex-col items-center gap-3 text-center">
                <Avatar className="h-20 w-20">
                  <AvatarFallback className="bg-primary text-primary-foreground text-lg font-semibold">
                    {m.initials}
                  </AvatarFallback>
                </Avatar>
                <div>
                  <p className="font-semibold text-foreground">{m.name}</p>
                  <p className="text-sm text-muted-foreground">{m.role}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="bg-primary py-16">
        <div className="mx-auto max-w-3xl px-6 text-center">
          <h2 className="text-3xl font-bold text-primary-foreground">Envie d'en savoir plus ?</h2>
          <p className="mt-4 text-primary-foreground/80">Contactez-nous ou essayez NexusFlow gratuitement.</p>
          <div className="mt-8 flex flex-col items-center justify-center gap-4 sm:flex-row">
            <Button size="lg" variant="secondary" asChild className="gap-2 px-8">
              <Link to="/contact">Nous contacter <ArrowRight className="h-4 w-4" /></Link>
            </Button>
            <Button size="lg" variant="outline" asChild className="border-primary-foreground/30 px-8 text-primary-foreground hover:bg-primary-foreground/10">
              <Link to="/signup">Essai gratuit</Link>
            </Button>
          </div>
        </div>
      </section>

      <PublicFooter />
    </div>
  );
}
