import { SUBSCRIPTION_PRICING as PRICES } from "@/lib/subscriptionPricing";
import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { useNavigate } from "react-router-dom";
import { useUpdateSubscription } from "@/hooks/useSubscription";
import { useToast } from "@/hooks/use-toast";
import nexusflowLogo from "@/assets/nexusflow-logo.png";
import { addDays } from "date-fns";
import { PaymentMethodDialog } from "@/components/PaymentMethodDialog";

const tiers = [
  {
    key: "freemium" as const,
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
    key: "pro" as const,
    name: "Pro",
    monthlyPrice: PRICES.pro.monthly,
    yearlyPrice: PRICES.pro.annual,
    description: "Pour les cabinets en croissance",
    badge: "Populaire",
    features: [
      `Jusqu’à ${PRICES.pro.clientLimit} clients`,
      "Suivi des deadlines avancé",
      "Facturation & e-invoicing",
      "Time tracking & mandats",
      "Compliance AML/KYC",
      `1 utilisateur inclus · ${PRICES.pro.extraUserMonthly} €/mois par utilisateur supplémentaire`,
      "Stockage 2 GB",
    ],
    cta: "Essai gratuit 14 jours",
    highlighted: true,
  },
  {
    key: "enterprise" as const,
    name: "Entreprise",
    monthlyPrice: PRICES.enterprise.monthly,
    yearlyPrice: PRICES.enterprise.annual,
    description: "Pour les grands cabinets",
    badge: null,
    features: [
      "Toutes les fonctionnalités Pro",
      "Clients illimités",
      "Utilisateurs illimités",
      "API & intégrations custom",
      "SSO / SAML",
      "Stockage illimité",
      "SLA garanti",
    ],
    cta: "Nous contacter",
    highlighted: false,
  },
];

export default function SelectPlan() {
  const navigate = useNavigate();
  const [isYearly, setIsYearly] = useState(false);
  const [loading, setLoading] = useState(false);
  const [showPayment, setShowPayment] = useState(false);
  const updateSub = useUpdateSubscription();
  const { toast } = useToast();

  const handleSelect = (planKey: "freemium" | "pro" | "enterprise") => {
    if (planKey === "enterprise") {
      navigate("/contact");
      return;
    }
    if (planKey === "pro") {
      setShowPayment(true);
      return;
    }
    // Freemium — activate directly
    activatePlan("freemium");
  };

  const activatePlan = async (planKey: "freemium" | "pro") => {
    setLoading(true);
    try {
      await updateSub.mutateAsync({
        plan: planKey,
        billing_period: isYearly ? "yearly" : "monthly",
        trial_ends_at: planKey === "pro" ? addDays(new Date(), 14).toISOString() : null,
      });
      toast({
        title: planKey === "pro" ? "Essai Pro activé !" : "Plan Freemium activé",
        description: planKey === "pro" ? "Vous bénéficiez de 14 jours d'essai gratuit." : "Vous pouvez commencer à utiliser NexusFlow.",
      });
      navigate("/onboarding");
    } catch {
      toast({ title: "Erreur", description: "Impossible de sauvegarder le plan.", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handlePaymentConfirm = async () => {
    setShowPayment(false);
    await activatePlan("pro");
  };

  return (
    <div className="min-h-screen bg-background">
      <div className="mx-auto max-w-4xl px-6 py-12 text-center">
        <img src={nexusflowLogo} alt="NexusFlow" className="mx-auto mb-4 h-16 w-16 object-contain" />
        <h1 className="text-3xl font-bold tracking-tight text-foreground sm:text-4xl">
          Choisissez votre plan
        </h1>
        <p className="mt-3 text-muted-foreground">
          Sélectionnez le plan qui correspond à vos besoins. Vous pourrez le modifier à tout moment.
        </p>

        <div className="mt-6 inline-flex items-center gap-3 rounded-full border bg-card p-1">
          <Button variant="ghost" aria-pressed={!isYearly}
            className={cn(
              "rounded-full px-5 py-2 text-sm font-medium transition-colors",
              !isYearly ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
            onClick={() => setIsYearly(false)}
          >
            Mensuel
          </Button>
          <Button variant="ghost" aria-pressed={isYearly}
            className={cn(
              "rounded-full px-5 py-2 text-sm font-medium transition-colors",
              isYearly ? "bg-primary text-primary-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            )}
            onClick={() => setIsYearly(true)}
          >
            Annuel

          </Button>
        </div>
      </div>

      <section className="mx-auto grid max-w-6xl gap-8 px-6 pb-24 md:grid-cols-3">
        {tiers.map((tier) => {
          const annualOnly = tier.name === "Entreprise";
          const price = annualOnly ? PRICES.enterprise.monthly : isYearly ? tier.yearlyPrice : tier.monthlyPrice;
          const period = !annualOnly && isYearly ? "/an" : "/mois";

          return (
            <Card
              key={tier.key}
              className={cn(
                "relative flex flex-col",
                tier.highlighted && "border-primary shadow-lg ring-1 ring-primary"
              )}
            >
              {tier.badge && (
                <Badge className="absolute -top-3 left-1/2 -translate-x-1/2">{tier.badge}</Badge>
              )}
              <CardHeader className="text-center">
                <CardTitle className="text-xl">{tier.name}</CardTitle>
                <CardDescription>{tier.description}</CardDescription>
                <div className="mt-4">
                  {price === null ? (
                    <span className="text-3xl font-bold text-foreground">Sur mesure</span>
                  ) : (
                    <div>
                      <span className="text-4xl font-bold text-foreground">€{price}</span>
                      <span className="text-muted-foreground">{period}</span>
                    </div>
                  )}
                </div>
                {annualOnly && <p className="mt-3 text-sm font-semibold text-primary">{PRICES.enterprise.annual} € HT payés en une fois pour l’année</p>}
              </CardHeader>
              <CardContent className="flex-1">
                <ul className="space-y-3">
                  {tier.features.map((f) => (
                    <li key={f} className="flex items-start gap-2 text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-accent" />
                      <span className="text-foreground">{f}</span>
                    </li>
                  ))}
                </ul>
              </CardContent>
              <CardFooter>
                <Button
                  className="w-full"
                  variant={tier.highlighted ? "default" : "outline"}
                  disabled={loading}
                  onClick={() => handleSelect(tier.key)}
                >
                  {tier.cta}
                </Button>
              </CardFooter>
            </Card>
          );
        })}
      </section>

      <PaymentMethodDialog
        open={showPayment}
        onOpenChange={setShowPayment}
        onConfirm={handlePaymentConfirm}
        loading={loading}
      />
    </div>
  );
}
