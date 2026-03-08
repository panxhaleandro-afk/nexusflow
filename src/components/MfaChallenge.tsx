import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useToast } from "@/hooks/use-toast";
import { Loader2, ShieldCheck } from "lucide-react";
import nexusflowLogo from "@/assets/nexusflow-logo.png";

interface MfaChallengeProps {
  onSuccess: () => void;
}

export function MfaChallenge({ onSuccess }: MfaChallengeProps) {
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();

  const handleVerify = async () => {
    setLoading(true);
    const { data: factors } = await supabase.auth.mfa.listFactors();
    const totp = factors?.totp?.find((f) => f.status === "verified");
    if (!totp) {
      toast({ title: "MFA error", description: "No verified TOTP factor found.", variant: "destructive" });
      setLoading(false);
      return;
    }
    const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId: totp.id });
    if (challengeErr) {
      toast({ title: "Challenge failed", description: challengeErr.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    const { error: verifyErr } = await supabase.auth.mfa.verify({
      factorId: totp.id,
      challengeId: challenge.id,
      code,
    });
    if (verifyErr) {
      toast({ title: "Invalid code", description: "Please check your authenticator app and try again.", variant: "destructive" });
      setCode("");
      setLoading(false);
      return;
    }
    onSuccess();
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          <img src={nexusflowLogo} alt="NexusFlow" className="mx-auto mb-2 h-12 w-12 object-contain" />
          <ShieldCheck className="mx-auto h-8 w-8 text-primary mb-2" />
          <CardTitle className="text-2xl">Two-Factor Verification</CardTitle>
          <CardDescription>Enter the 6-digit code from your authenticator app</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col items-center gap-4">
          <InputOTP maxLength={6} value={code} onChange={setCode}>
            <InputOTPGroup>
              <InputOTPSlot index={0} />
              <InputOTPSlot index={1} />
              <InputOTPSlot index={2} />
              <InputOTPSlot index={3} />
              <InputOTPSlot index={4} />
              <InputOTPSlot index={5} />
            </InputOTPGroup>
          </InputOTP>
          <Button className="w-full" onClick={handleVerify} disabled={loading || code.length !== 6}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
            Verify
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
