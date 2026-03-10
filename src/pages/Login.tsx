import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { MfaChallenge } from "@/components/MfaChallenge";
import nexusflowLogo from "@/assets/nexusflow-logo.png";
import PublicFooter from "@/components/PublicFooter";

export default function Login() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [needsMfa, setNeedsMfa] = useState(false);
  const navigate = useNavigate();
  const { toast } = useToast();

  const goAfterLogin = async () => {
    // Check subscription plan
    const { data: sub } = await supabase
      .from("subscriptions" as any)
      .select("plan")
      .eq("user_id", (await supabase.auth.getUser()).data.user?.id)
      .maybeSingle();
    
    if (!sub || (sub as any).plan === "freemium") {
      // Check if this is a brand new user who hasn't selected a plan yet
      // If plan is still default freemium AND no company profile, send to select-plan
      const { data: profile } = await supabase
        .from("company_profiles")
        .select("id")
        .limit(1)
        .maybeSingle();
      if (!profile) {
        navigate("/select-plan");
        return;
      }
    }

    // Check onboarding
    const { data: companyProfile } = await supabase
      .from("company_profiles")
      .select("id")
      .limit(1)
      .maybeSingle();
    navigate(companyProfile ? "/dashboard" : "/onboarding");
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      toast({ title: "Login failed", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    // Check if user has MFA enrolled
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const hasVerifiedTotp = factors?.totp?.some((f) => f.status === "verified");
    if (hasVerifiedTotp) {
      setNeedsMfa(true);
      setLoading(false);
      return;
    }
    await goAfterLogin();
    setLoading(false);
  };

  if (needsMfa) {
    return <MfaChallenge onSuccess={() => goAfterLogin()} />;
  }

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <div className="flex flex-1 items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <img src={nexusflowLogo} alt="NexusFlow" className="mx-auto mb-3 h-16 w-16 object-contain" />
          <CardTitle className="text-2xl">Welcome back</CardTitle>
          <CardDescription>Sign in to your NexusFlow account</CardDescription>
        </CardHeader>
        <form onSubmit={handleLogin}>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="password">Password</Label>
                <Link to="/forgot-password" className="text-sm text-muted-foreground hover:text-primary">Forgot password?</Link>
              </div>
              <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
            </div>
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in…" : "Sign in"}
            </Button>
            <p className="text-sm text-muted-foreground">
              Don't have an account?{" "}
              <Link to="/signup" className="text-accent hover:underline">Sign up</Link>
            </p>
          </CardFooter>
        </form>
      </Card>
      </div>
      <PublicFooter />
    </div>
  );
}
