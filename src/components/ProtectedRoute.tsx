import { useQuery } from "@tanstack/react-query";
import { Navigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { MfaChallenge } from "@/components/MfaChallenge";
import { Button } from "@/components/ui/button";
import { needsSecondFactor, sessionAal } from "../../supabase/functions/_shared/mfa";

export function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, session, loading, signOut } = useAuth();
  const token = session?.access_token ?? "";
  const aal = sessionAal(token);

  // Keyed on the level, not the token, so the hourly token refresh does not reset open pages.
  const mfa = useQuery({
    queryKey: ["mfa_required", user?.id, aal],
    queryFn: async () => {
      const { data, error } = await supabase.auth.mfa.listFactors();
      if (error) throw error;
      return needsSecondFactor(data.all, token);
    },
    enabled: !!user && aal !== "aal2",
    staleTime: Infinity,
    retry: 1,
  });

  if (!loading && !user) return <Navigate to="/" replace />;

  if (user && aal !== "aal2" && mfa.isError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <p>Impossible de vérifier la sécurité de votre connexion.</p>
        <div className="flex gap-3">
          <Button onClick={() => mfa.refetch()} disabled={mfa.isFetching}>Réessayer</Button>
          <Button variant="outline" onClick={() => signOut()}>Se déconnecter</Button>
        </div>
      </div>
    );
  }

  if (loading || (aal !== "aal2" && mfa.data === undefined)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
      </div>
    );
  }

  // A successful code raises the session to aal2, which re-renders this route.
  if (aal !== "aal2" && mfa.data) return <MfaChallenge onSuccess={() => {}} />;

  return <>{children}</>;
}
