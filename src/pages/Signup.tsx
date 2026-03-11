import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { signupSchema, useClientRateLimit } from "@/lib/validation";
import { Checkbox } from "@/components/ui/checkbox";
import nexusflowLogo from "@/assets/nexusflow-logo.png";
import PublicFooter from "@/components/PublicFooter";
import { usePageMeta } from "@/hooks/usePageMeta";

export default function Signup() {
  usePageMeta({ title: "Inscription — NexusFlow", description: "Créez votre compte NexusFlow gratuitement et commencez à gérer votre cabinet comptable." });
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [loading, setLoading] = useState(false);
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const navigate = useNavigate();
  const { toast } = useToast();
  const canProceed = useClientRateLimit(2000);

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});

    if (!acceptTerms) {
      setErrors({ terms: "Vous devez accepter les CGU et la politique de confidentialité." });
      return;
    }

    const result = signupSchema.safeParse({ fullName, email, password });
    if (!result.success) {
      const fieldErrors: Record<string, string> = {};
      result.error.errors.forEach((err) => {
        if (err.path[0]) fieldErrors[String(err.path[0])] = err.message;
      });
      setErrors(fieldErrors);
      return;
    }

    if (!canProceed()) {
      toast({ title: "Trop rapide", description: "Veuillez patienter avant de réessayer.", variant: "destructive" });
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: result.data.email,
      password: result.data.password,
      options: {
        data: { full_name: result.data.fullName },
        emailRedirectTo: window.location.origin,
      },
    });
    if (error) {
      toast({ title: "Signup failed", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Check your email", description: "We sent you a confirmation link." });
      navigate("/login");
    }
    setLoading(false);
  };

  return (
    <div className="flex min-h-screen flex-col bg-muted/30">
      <div className="flex flex-1 items-center justify-center px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <img src={nexusflowLogo} alt="NexusFlow" className="mx-auto mb-3 h-16 w-16 object-contain" />
          <CardTitle className="text-2xl">Create your account</CardTitle>
          <CardDescription>Get started with NexusFlow</CardDescription>
        </CardHeader>
        <form onSubmit={handleSignup} noValidate>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Full name</Label>
              <Input id="name" placeholder="Jan Peeters" value={fullName} onChange={(e) => setFullName(e.target.value)} required aria-invalid={!!errors.fullName} />
              {errors.fullName && <p className="text-sm text-destructive">{errors.fullName}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input id="email" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required aria-invalid={!!errors.email} />
              {errors.email && <p className="text-sm text-destructive">{errors.email}</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input id="password" type="password" placeholder="Min. 6 characters" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6} aria-invalid={!!errors.password} />
              {errors.password && <p className="text-sm text-destructive">{errors.password}</p>}
            </div>
            <div className="flex items-start gap-2">
              <Checkbox
                id="accept-terms"
                checked={acceptTerms}
                onCheckedChange={(v) => setAcceptTerms(v === true)}
                aria-invalid={!!errors.terms}
              />
              <label htmlFor="accept-terms" className="text-sm text-muted-foreground leading-tight">
                J'accepte les{" "}
                <Link to="/terms" className="text-primary hover:underline" target="_blank">CGU</Link>{" "}
                et la{" "}
                <Link to="/privacy" className="text-primary hover:underline" target="_blank">politique de confidentialité</Link>.
              </label>
            </div>
            {errors.terms && <p className="text-sm text-destructive">{errors.terms}</p>}
          </CardContent>
          <CardFooter className="flex flex-col gap-4">
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Creating account…" : "Create account"}
            </Button>
            <p className="text-sm text-muted-foreground">
              Already have an account?{" "}
              <Link to="/login" className="text-accent hover:underline">Sign in</Link>
            </p>
          </CardFooter>
        </form>
      </Card>
      </div>
      <PublicFooter />
    </div>
  );
}
