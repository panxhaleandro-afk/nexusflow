import { ReactNode } from "react";
import { useSubscription, SubscriptionPlan } from "@/hooks/useSubscription";
import { Lock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";

interface FeatureGateProps {
  requiredPlan: SubscriptionPlan;
  children: ReactNode;
  fallback?: ReactNode;
}

export function FeatureGate({ requiredPlan, children, fallback }: FeatureGateProps) {
  const { plan } = useSubscription();
  const navigate = useNavigate();

  const planOrder: Record<SubscriptionPlan, number> = { freemium: 0, pro: 1, enterprise: 2 };
  const hasAccess = planOrder[plan] >= planOrder[requiredPlan];

  if (hasAccess) return <>{children}</>;

  if (fallback) return <>{fallback}</>;

  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 text-center">
      <div className="rounded-full bg-muted p-4">
        <Lock className="h-8 w-8 text-muted-foreground" />
      </div>
      <h3 className="text-lg font-semibold text-foreground">Fonctionnalité {requiredPlan === "enterprise" ? "Enterprise" : "Pro"}</h3>
      <p className="max-w-md text-sm text-muted-foreground">
        Cette fonctionnalité nécessite un abonnement {requiredPlan === "enterprise" ? "Enterprise" : "Pro"}. 
        Mettez à niveau votre plan pour y accéder.
      </p>
      <Button onClick={() => navigate("/settings")} variant="default">
        Mettre à niveau
      </Button>
    </div>
  );
}

export function useCanAccess(requiredPlan: SubscriptionPlan): boolean {
  const { plan } = useSubscription();
  const planOrder: Record<SubscriptionPlan, number> = { freemium: 0, pro: 1, enterprise: 2 };
  return planOrder[plan] >= planOrder[requiredPlan];
}
