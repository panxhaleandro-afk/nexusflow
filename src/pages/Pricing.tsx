import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import nexusflowLogo from "@/assets/nexusflow-logo.png";

const tiers = [
  {
    name: "Freemium",
    price: "0",
    description: "Pour les indépendants qui démarrent",
    badge: null,
    features: [
      "Jusqu'à 5 clients",
      "Suivi des deadlines",
      "Facturation de base",
      "1 utilisateur",
      "Stockage 100 MB",
    ],
    cta: "Commencer gratuitement",
    highlighted: false,
  },
  {
    name: "Pro",
    price: "49",
    description: "Pour les cabinets en croissance",
    badge: "Populaire",
    features: [
      "Clients illimités",
      "Suivi des deadlines avancé",
      "Facturation & e-invoicing",
      "Time tracking & mandats",
      "Compliance AML/KYC",
      "Jusqu'à 5 utilisateurs",
      "Stockage 10 GB",
      "Support prioritaire",
    ],
    cta: "Essai gratuit 14 jours",
    highlighted: true,
  },
  {
    name: "Enterprise",
    price: "Sur mesure",
    description: "Pour les grands cabinets",
    badge: null,
    features: [
      "Tout le plan Pro",
      "Utilisateurs illimités",
      "API & intégrations custom",
      "SSO / SAML",
      "Stockage illimité",
      "SLA garanti",
      "Account manager dédié",
      "Formation sur site",
    ],
    cta: "Nous contacter",
    highlighted: false,
  },
];

export default function Pricing() {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b bg-card">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => navigate("/")}>
            <img src={nexusflowLogo} alt="NexusFlow" className="h-10 w-10 rounded-lg object-contain" />
            <span className="text-lg font-semibold text-foreground">NexusFlow</span>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => navigate("/login")}>Se connecter</Button>
            <Button onClick={() => navigate("/signup")}>S'inscrire</Button>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="mx-auto max-w-4xl px-6 py-16 text-center">
        <h1 className="text-4xl font-bold tracking-tight text-foreground sm:text-5xl">
          Un plan pour chaque cabinet
        </h1>
        <p className="mt-4 text-lg text-muted-foreground">
          Commencez gratuitement, évoluez sans limites. Tous les prix sont HT/mois.
        </p>
      </section>

      {/* Pricing Cards */}
      <section className="mx-auto grid max-w-6xl gap-8 px-6 pb-24 md:grid-cols-3">
        {tiers.map((tier) => (
          <Card
            key={tier.name}
            className={cn(
              "relative flex flex-col",
              tier.highlighted && "border-primary shadow-lg ring-1 ring-primary"
            )}
          >
            {tier.badge && (
              <Badge className="absolute -top-3 left-1/2 -translate-x-1/2">
                {tier.badge}
              </Badge>
            )}
            <CardHeader className="text-center">
              <CardTitle className="text-xl">{tier.name}</CardTitle>
              <CardDescription>{tier.description}</CardDescription>
              <div className="mt-4">
                {tier.price === "Sur mesure" ? (
                  <span className="text-3xl font-bold text-foreground">Sur mesure</span>
                ) : (
                  <>
                    <span className="text-4xl font-bold text-foreground">€{tier.price}</span>
                    <span className="text-muted-foreground">/mois</span>
                  </>
                )}
              </div>
            </CardHeader>
            <CardContent className="flex-1">
              <ul className="space-y-3">
                {tier.features.map((feature) => (
                  <li key={feature} className="flex items-start gap-2 text-sm">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                    <span className="text-foreground">{feature}</span>
                  </li>
                ))}
              </ul>
            </CardContent>
            <CardFooter>
              <Button
                className="w-full"
                variant={tier.highlighted ? "default" : "outline"}
                onClick={() => navigate("/signup")}
              >
                {tier.cta}
              </Button>
            </CardFooter>
          </Card>
        ))}
      </section>
    </div>
  );
}
