import { SUBSCRIPTION_PRICING as PRICES } from "@/lib/subscriptionPricing";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { EmailSenderSettings } from "@/components/EmailSenderSettings";
import FirmTeamCard from "@/components/FirmTeamCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { useAuditLog } from "@/hooks/useAuditLog";
import { useSubscription, useUpdateSubscription } from "@/hooks/useSubscription";
import { ScrollArea } from "@/components/ui/scroll-area";
import { ObligationTypesManager } from "@/components/ObligationTypesManager";
import { CompanyProfileSettings } from "@/components/CompanyProfileSettings";
import { PeppolWebhookCard } from "@/components/PeppolWebhookCard";
import { PeppolProviderSettings } from "@/components/PeppolProviderSettings";
import { OdooSettings } from "@/components/OdooSettings";
import { MfaEnroll } from "@/components/MfaEnroll";
import { useToast } from "@/hooks/use-toast";
import { Crown, Sparkles, FileText, ArrowRight } from "lucide-react";
import { addDays } from "date-fns";
import { useState } from "react";
import { PaymentMethodDialog } from "@/components/PaymentMethodDialog";

export default function SettingsPage() {
  const { user } = useAuth();
  const { data: auditEntries = [], isLoading } = useAuditLog(100);
  const { plan, isTrialing, trialDaysLeft, isFreemium, isPro } = useSubscription();
  const updateSub = useUpdateSubscription();
  const { toast } = useToast();
  const [upgrading, setUpgrading] = useState(false);
  const [showPayment, setShowPayment] = useState(false);

  const handleUpgradeConfirm = async () => {
    setUpgrading(true);
    try {
      await updateSub.mutateAsync({
        plan: "pro",
        billing_period: "monthly",
        trial_ends_at: addDays(new Date(), 14).toISOString(),
      });
      setShowPayment(false);
      toast({
        title: "Essai Pro activé ! 🎉",
        description: "Vous bénéficiez de 14 jours d'essai gratuit de toutes les fonctionnalités Pro.",
      });
    } catch {
      toast({ title: "Erreur", description: "Impossible de mettre à jour l'abonnement.", variant: "destructive" });
    } finally {
      setUpgrading(false);
    }
  };

  const handleDowngrade = async () => {
    setUpgrading(true);
    try {
      await updateSub.mutateAsync({
        plan: "freemium",
        billing_period: "monthly",
        trial_ends_at: null,
      });
      toast({ title: "Plan Freemium activé", description: "Vous êtes repassé au plan gratuit." });
    } catch {
      toast({ title: "Erreur", description: "Impossible de mettre à jour l'abonnement.", variant: "destructive" });
    } finally {
      setUpgrading(false);
    }
  };

  const planLabel = plan === "pro" ? "Pro" : plan === "enterprise" ? "Enterprise" : "Freemium";
  const planVariant = isPro ? "default" : "secondary";

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Paramètres</h1>
        <p className="text-sm text-muted-foreground">Gérez votre compte et votre abonnement</p>
      </div>

      {/* Subscription Card */}
      <Card className={isPro ? "border-primary/50" : ""}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {isPro ? <Crown className="h-5 w-5 text-primary" /> : <Sparkles className="h-5 w-5 text-muted-foreground" />}
              <CardTitle className="text-base">Abonnement</CardTitle>
            </div>
            <Badge variant={planVariant}>{planLabel}</Badge>
          </div>
          <CardDescription>
            {isTrialing
              ? `Essai Pro en cours — ${trialDaysLeft} jour${trialDaysLeft > 1 ? "s" : ""} restant${trialDaysLeft > 1 ? "s" : ""}`
              : isFreemium
                ? "Vous êtes sur le plan gratuit avec des fonctionnalités limitées."
                : "Vous bénéficiez de toutes les fonctionnalités Pro."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {isFreemium ? (
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">
                <p>Le plan <strong>Pro</strong> inclut : jusqu’à {PRICES.pro.clientLimit} clients pour {PRICES.pro.monthly} €/mois, deadlines avancées, time tracking, compliance AML/KYC, et plus encore.</p>
                <p className="mt-1">Essayez gratuitement pendant 14 jours, sans engagement.</p>
              </div>
              <Button onClick={() => setShowPayment(true)} disabled={upgrading} className="gap-2">
                <Crown className="h-4 w-4" />
                Passer au Pro — Essai 14 jours gratuit
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="text-sm text-muted-foreground">
                <p>Vous avez accès à toutes les fonctionnalités Pro.</p>
              </div>
              <Button variant="outline" size="sm" onClick={handleDowngrade} disabled={upgrading}>
                {upgrading ? "En cours…" : "Revenir au plan Freemium"}
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Compte</CardTitle>
          <CardDescription>Vos informations de compte</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          <div>
            <p className="text-sm text-muted-foreground">Email</p>
            <p className="font-medium">{user?.email}</p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Membre depuis</p>
            <p className="font-medium">{user?.created_at ? new Date(user.created_at).toLocaleDateString() : "—"}</p>
          </div>
        </CardContent>
      </Card>

      <MfaEnroll />

      <CompanyProfileSettings />
      <FirmTeamCard />

      <EmailSenderSettings />

      <OdooSettings />

      <PeppolProviderSettings />

      <PeppolWebhookCard />

      <ObligationTypesManager />

      {/* Invoice number change history */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" /> Historique des modifications de numéros de facture
          </CardTitle>
          <CardDescription>Trace des renumérotations effectuées sur les factures (ancien → nouveau)</CardDescription>
        </CardHeader>
        <CardContent>
          {(() => {
            const invoiceNumberChanges = (auditEntries as any[]).filter(
              (e) => e.action === "update_invoice_number"
            );
            if (isLoading) {
              return (
                <div className="flex items-center justify-center py-8">
                  <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                </div>
              );
            }
            if (invoiceNumberChanges.length === 0) {
              return (
                <p className="text-sm text-muted-foreground text-center py-8">
                  Aucune modification de numéro de facture enregistrée.
                </p>
              );
            }
            return (
              <ScrollArea className="h-[300px]">
                <div className="space-y-2">
                  {invoiceNumberChanges.map((entry: any) => {
                    const from = entry.details?.from ?? "—";
                    const to = entry.details?.to ?? "—";
                    return (
                      <div key={entry.id} className="flex items-center justify-between p-3 rounded-md border text-sm">
                        <div className="flex items-center gap-3 min-w-0">
                          <Badge variant="outline" className="font-mono shrink-0">{from}</Badge>
                          <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
                          <Badge className="font-mono shrink-0">{to}</Badge>
                        </div>
                        <div className="text-xs text-muted-foreground text-right shrink-0 ml-3">
                          {new Date(entry.created_at).toLocaleString()}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </ScrollArea>
            );
          })()}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">RGPD & Journal d'audit</CardTitle>
          <CardDescription>Opérations récentes enregistrées pour la traçabilité</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <div className="h-6 w-6 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            </div>
          ) : auditEntries.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-8">Aucune entrée dans le journal d'audit. Les actions seront enregistrées lors de l'utilisation de l'application.</p>
          ) : (
            <ScrollArea className="h-[400px]">
              <div className="space-y-2">
                {auditEntries.map((entry: any) => (
                  <div key={entry.id} className="flex items-start justify-between p-3 rounded-md border text-sm">
                    <div>
                      <p className="font-medium">{entry.action}</p>
                      <p className="text-xs text-muted-foreground">
                        {entry.table_name && `Table: ${entry.table_name} · `}
                        {new Date(entry.created_at).toLocaleString()}
                      </p>
                      {entry.details && (
                        <p className="text-xs text-muted-foreground mt-1 max-w-md truncate">
                          {JSON.stringify(entry.details)}
                        </p>
                      )}
                    </div>
                    {entry.table_name && (
                      <Badge variant="outline" className="text-xs shrink-0">{entry.table_name}</Badge>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      <PaymentMethodDialog
        open={showPayment}
        onOpenChange={setShowPayment}
        onConfirm={handleUpgradeConfirm}
        loading={upgrading}
      />
    </div>
  );
}
