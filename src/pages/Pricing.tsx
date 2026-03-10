import { useState } from "react";
import { Check } from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import nexusflowLogo from "@/assets/nexusflow-logo.png";

const tiers = [
  {
    name: "Freemium",
    monthlyPrice: 0,
    yearlyPrice: 0,
    description: "Pour les indépendants qui démarrent",
    badge: null,
    features: [
      "Jusqu'à 2 clients",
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
    monthlyPrice: 7,
    yearlyPrice: 70,
    description: "Pour les cabinets en croissance",
    badge: "Populaire",
    features: [
      "Clients illimités",
      "Suivi des deadlines avancé",
      "Facturation & e-invoicing",
      "Time tracking & mandats",
      "Compliance AML/KYC",
      "1 utilisateur (7€ supplémentaires par utilisateur)",
      "Stockage 2 GB",
    ],
    cta: "Essai gratuit 14 jours",
    highlighted: true,
  },
  {
    name: "Enterprise",
    monthlyPrice: null,
    yearlyPrice: null,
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
  const [isYearly, setIsYearly] = useState(false);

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
          Commencez gratuitement, évoluez sans limites. Tous les prix sont HT.
        </p>

        {/* Toggle mensuel / annuel */}
        <div className="mt-8 inline-flex items-center gap-3 rounded-full border bg-card p-1">
          <button
            className={cn(
              "rounded-full px-5 py-2 text-sm font-medium transition-colors",
              !isYearly ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
            onClick={() => setIsYearly(false)}
          >
            Mensuel
          </button>
          <button
            className={cn(
              "rounded-full px-5 py-2 text-sm font-medium transition-colors",
              isYearly ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
            onClick={() => setIsYearly(true)}
          >
            Annuel
            <Badge variant="secondary" className="ml-2 text-xs">-17%</Badge>
          </button>
        </div>
      </section>

      {/* Pricing Cards */}
      <section className="mx-auto grid max-w-6xl gap-8 px-6 pb-24 md:grid-cols-3">
        {tiers.map((tier) => {
          const price = isYearly ? tier.yearlyPrice : tier.monthlyPrice;
          const period = isYearly ? "/an" : "/mois";

          return (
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
                <div className="mt-4" key={`${tier.name}-${isYearly}`}>
                  {price === null ? (
                    <span className="text-3xl font-bold text-foreground">Sur mesure</span>
                  ) : (
                    <div className="animate-scale-in">
                      <span className="text-4xl font-bold text-foreground">€{price}</span>
                      <span className="text-muted-foreground">{period}</span>
                    </div>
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
          );
        })}
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-3xl px-6 pb-24">
        <h2 className="mb-8 text-center text-3xl font-bold text-foreground">
          Questions fréquentes
        </h2>
        <Accordion type="single" collapsible className="w-full">
          <AccordionItem value="trial">
            <AccordionTrigger>Comment fonctionne l'essai gratuit de 14 jours ?</AccordionTrigger>
            <AccordionContent>
              Vous accédez à toutes les fonctionnalités du plan Pro pendant 14 jours, sans engagement ni carte bancaire. À la fin de la période d'essai, vous pouvez choisir de souscrire ou de revenir au plan Freemium.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="switch">
            <AccordionTrigger>Puis-je changer de plan à tout moment ?</AccordionTrigger>
            <AccordionContent>
              Oui, vous pouvez passer d'un plan à l'autre à tout moment. Si vous upgradez, la différence est calculée au prorata. Si vous downgradez, le changement prend effet à la fin de la période de facturation en cours.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="users">
            <AccordionTrigger>Comment fonctionne la tarification par utilisateur ?</AccordionTrigger>
            <AccordionContent>
              Le plan Pro inclut 1 utilisateur. Chaque utilisateur supplémentaire coûte 7€/mois. Vous pouvez ajouter ou retirer des utilisateurs à tout moment depuis vos paramètres.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="annual">
            <AccordionTrigger>Quels sont les avantages de l'abonnement annuel ?</AccordionTrigger>
            <AccordionContent>
              L'abonnement annuel vous fait économiser environ 17% par rapport au paiement mensuel. Il est facturé en une seule fois pour l'année complète.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="data">
            <AccordionTrigger>Mes données sont-elles sécurisées ?</AccordionTrigger>
            <AccordionContent>
              Absolument. Toutes les données sont chiffrées en transit et au repos. Nous sommes conformes au RGPD et hébergeons nos serveurs en Europe. Des sauvegardes automatiques sont effectuées quotidiennement.
            </AccordionContent>
          </AccordionItem>
          <AccordionItem value="cancel">
            <AccordionTrigger>Comment annuler mon abonnement ?</AccordionTrigger>
            <AccordionContent>
              Vous pouvez annuler à tout moment depuis vos paramètres. Votre accès Pro reste actif jusqu'à la fin de la période payée. Vos données restent accessibles sur le plan Freemium.
            </AccordionContent>
          </AccordionItem>
        </Accordion>
      </section>
    </div>
  );
}
