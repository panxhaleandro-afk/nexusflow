import { useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { useToast } from "@/hooks/use-toast";
import { Shield, ShieldCheck, ShieldOff, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export function MfaEnroll() {
  const [step, setStep] = useState<"idle" | "enrolling" | "verifying" | "enrolled">("idle");
  const [qrCode, setQrCode] = useState("");
  const [factorId, setFactorId] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [mfaEnabled, setMfaEnabled] = useState(false);
  const [checking, setChecking] = useState(true);
  const { toast } = useToast();

  // Check if MFA is already enrolled
  useState(() => {
    (async () => {
      const { data } = await supabase.auth.mfa.listFactors();
      const totp = data?.totp ?? [];
      const verified = totp.find((f) => f.status === "verified");
      if (verified) {
        setMfaEnabled(true);
        setFactorId(verified.id);
        setStep("enrolled");
      }
      setChecking(false);
    })();
  });

  const handleEnroll = async () => {
    setLoading(true);
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: "NexusFlow TOTP" });
    if (error) {
      toast({ title: "MFA enrollment failed", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    setQrCode(data.totp.qr_code);
    setFactorId(data.id);
    setStep("verifying");
    setLoading(false);
  };

  const handleVerify = async () => {
    setLoading(true);
    const { data: challenge, error: challengeErr } = await supabase.auth.mfa.challenge({ factorId });
    if (challengeErr) {
      toast({ title: "Challenge failed", description: challengeErr.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    const { error: verifyErr } = await supabase.auth.mfa.verify({ factorId, challengeId: challenge.id, code });
    if (verifyErr) {
      toast({ title: "Invalid code", description: verifyErr.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    setMfaEnabled(true);
    setStep("enrolled");
    setLoading(false);
    toast({ title: "MFA enabled", description: "Two-factor authentication is now active on your account." });
  };

  const handleUnenroll = async () => {
    setLoading(true);
    const { error } = await supabase.auth.mfa.unenroll({ factorId });
    if (error) {
      toast({ title: "Failed to disable MFA", description: error.message, variant: "destructive" });
      setLoading(false);
      return;
    }
    setMfaEnabled(false);
    setStep("idle");
    setLoading(false);
    toast({ title: "MFA disabled", description: "Two-factor authentication has been removed." });
  };

  if (checking) return null;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          {mfaEnabled ? <ShieldCheck className="h-4 w-4 text-green-600" /> : <Shield className="h-4 w-4" />}
          Two-Factor Authentication (TOTP)
        </CardTitle>
        <CardDescription>
          {mfaEnabled
            ? "MFA is enabled. Your account is protected with a time-based one-time password."
            : "Add an extra layer of security by enabling TOTP-based two-factor authentication."}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {step === "idle" && (
          <Button onClick={handleEnroll} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Shield className="h-4 w-4 mr-2" />}
            Enable MFA
          </Button>
        )}

        {step === "verifying" && (
          <div className="space-y-4">
            <Alert>
              <AlertDescription>
                Scan this QR code with your authenticator app (Google Authenticator, Authy, etc.), then enter the 6-digit code below.
              </AlertDescription>
            </Alert>
            {qrCode && <img src={qrCode} alt="TOTP QR Code" className="mx-auto w-48 h-48 rounded-lg border" />}
            <div className="flex flex-col items-center gap-3">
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
              <Button onClick={handleVerify} disabled={loading || code.length !== 6}>
                {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : null}
                Verify & Activate
              </Button>
            </div>
          </div>
        )}

        {step === "enrolled" && (
          <Button variant="destructive" size="sm" onClick={handleUnenroll} disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <ShieldOff className="h-4 w-4 mr-2" />}
            Disable MFA
          </Button>
        )}
      </CardContent>
    </Card>
  );
}
