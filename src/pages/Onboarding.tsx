import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useUpsertCompanyProfile } from "@/hooks/useCompanyProfile";
import { useCreateClient } from "@/hooks/useClients";
import { useToast } from "@/hooks/use-toast";
import { Building2, UserPlus, Rocket, CheckCircle2, ArrowLeft, ArrowRight, SkipForward } from "lucide-react";
import nexusflowLogo from "@/assets/nexusflow-logo.png";

const STEPS = ["Bienvenue", "Profil cabinet", "Premier client", "Terminé"];

export default function Onboarding() {
  const [step, setStep] = useState(0);
  const navigate = useNavigate();
  const { toast } = useToast();
  const upsertProfile = useUpsertCompanyProfile();
  const createClient = useCreateClient();

  // Company profile form
  const [company, setCompany] = useState({
    company_name: "",
    vat_number: "",
    address: "",
    postal_code: "",
    city: "",
    email: "",
    iban: "",
    country: "Belgium",
  });
  const isAL = company.country === "Albania";

  // Client form
  const [client, setClient] = useState({
    company_name: "",
    vat_number: "",
    email: "",
    client_type: "business",
  });

  const progress = ((step + 1) / STEPS.length) * 100;

  const handleSaveProfile = async () => {
    try {
      await upsertProfile.mutateAsync(company);
      toast({ title: "Profil sauvegardé" });
      setStep(2);
    } catch {
      toast({ title: "Erreur", description: "Impossible de sauvegarder le profil", variant: "destructive" });
    }
  };

  const handleSaveClient = async () => {
    if (!client.company_name.trim()) {
      toast({ title: "Le nom est requis", variant: "destructive" });
      return;
    }
    try {
      await createClient.mutateAsync(client as any);
      toast({ title: "Client ajouté" });
      setStep(3);
    } catch {
      toast({ title: "Erreur", description: "Impossible d'ajouter le client", variant: "destructive" });
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-muted/30 px-4 py-8">
      <div className="w-full max-w-lg space-y-6">
        {/* Progress */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            {STEPS.map((label, i) => (
              <span key={label} className={i === step ? "font-semibold text-primary" : ""}>
                {label}
              </span>
            ))}
          </div>
          <Progress value={progress} className="h-2" />
        </div>

        {/* Step 0: Welcome */}
        {step === 0 && (
          <Card>
            <CardHeader className="text-center">
              <img src={nexusflowLogo} alt="NexusFlow" className="mx-auto mb-3 h-18 w-18 object-contain" />
              <CardTitle className="text-2xl">Bienvenue sur NexusFlow 🎉</CardTitle>
              <CardDescription className="mt-2">
                Configurons votre cabinet en quelques étapes. Vous pourrez modifier ces informations à tout moment dans les paramètres.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col items-center gap-4 pb-2">
              <div className="grid grid-cols-3 gap-4 text-center text-sm text-muted-foreground">
                <div className="flex flex-col items-center gap-2">
                  <Building2 className="h-8 w-8 text-primary" />
                  <span>Profil cabinet</span>
                </div>
                <div className="flex flex-col items-center gap-2">
                  <UserPlus className="h-8 w-8 text-primary" />
                  <span>Premier client</span>
                </div>
                <div className="flex flex-col items-center gap-2">
                  <Rocket className="h-8 w-8 text-primary" />
                  <span>C'est parti !</span>
                </div>
              </div>
            </CardContent>
            <CardFooter>
              <Button className="w-full" onClick={() => setStep(1)}>
                Commencer <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </CardFooter>
          </Card>
        )}

        {/* Step 1: Company Profile */}
        {step === 1 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" /> Profil de votre cabinet
              </CardTitle>
              <CardDescription>Ces informations apparaîtront sur vos factures.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label>Pays du cabinet</Label>
                <Select value={company.country} onValueChange={(v) => setCompany({ ...company, country: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Belgium">Belgique</SelectItem>
                    <SelectItem value="Albania">Albanie</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="co_name">Nom du cabinet *</Label>
                <Input id="co_name" placeholder={isAL ? "Zyra Kontabiliteti SH.P.K." : "Mon Cabinet SPRL"} value={company.company_name} onChange={(e) => setCompany({ ...company, company_name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="co_vat">{isAL ? "NIPT (TVA)" : "Numéro de TVA"}</Label>
                  <Input id="co_vat" placeholder={isAL ? "K12345678L" : "BE0123456789"} value={company.vat_number} onChange={(e) => setCompany({ ...company, vat_number: e.target.value.toUpperCase() })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="co_email">Email</Label>
                  <Input id="co_email" type="email" placeholder="info@cabinet.be" value={company.email} onChange={(e) => setCompany({ ...company, email: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="co_address">Adresse</Label>
                <Input id="co_address" placeholder={isAL ? "Rruga e Durrësit 1" : "Rue de la Loi 1"} value={company.address} onChange={(e) => setCompany({ ...company, address: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="co_postal">Code postal</Label>
                  <Input id="co_postal" placeholder={isAL ? "1001" : "1000"} value={company.postal_code} onChange={(e) => setCompany({ ...company, postal_code: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="co_city">Ville</Label>
                  <Input id="co_city" placeholder={isAL ? "Tiranë" : "Bruxelles"} value={company.city} onChange={(e) => setCompany({ ...company, city: e.target.value })} />
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="co_iban">IBAN</Label>
                <Input id="co_iban" placeholder={isAL ? "AL00 0000 0000 0000 0000 0000 0000" : "BE00 0000 0000 0000"} value={company.iban} onChange={(e) => setCompany({ ...company, iban: e.target.value })} />
              </div>
            </CardContent>
            <CardFooter className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(0)}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Retour
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(2)}>
                  <SkipForward className="mr-2 h-4 w-4" /> Passer
                </Button>
                <Button onClick={handleSaveProfile} disabled={upsertProfile.isPending || !company.company_name.trim()}>
                  {upsertProfile.isPending ? "Sauvegarde…" : "Suivant"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardFooter>
          </Card>
        )}

        {/* Step 2: First Client */}
        {step === 2 && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="h-5 w-5" /> Ajoutez votre premier client
              </CardTitle>
              <CardDescription>Vous pourrez en ajouter d'autres plus tard.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="cl_name">Nom / Raison sociale *</Label>
                <Input id="cl_name" placeholder="Société Example SA" value={client.company_name} onChange={(e) => setClient({ ...client, company_name: e.target.value })} />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="cl_vat">Numéro de TVA</Label>
                  <Input id="cl_vat" placeholder="BE0123456789" value={client.vat_number} onChange={(e) => setClient({ ...client, vat_number: e.target.value })} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="cl_type">Type</Label>
                  <Select value={client.client_type} onValueChange={(v) => setClient({ ...client, client_type: v })}>
                    <SelectTrigger id="cl_type">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="business">Entreprise</SelectItem>
                      <SelectItem value="individual">Particulier</SelectItem>
                      <SelectItem value="nonprofit">ASBL</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="cl_email">Email</Label>
                <Input id="cl_email" type="email" placeholder="contact@example.be" value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} />
              </div>
            </CardContent>
            <CardFooter className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(1)}>
                <ArrowLeft className="mr-2 h-4 w-4" /> Retour
              </Button>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setStep(3)}>
                  <SkipForward className="mr-2 h-4 w-4" /> Passer
                </Button>
                <Button onClick={handleSaveClient} disabled={createClient.isPending || !client.company_name.trim()}>
                  {createClient.isPending ? "Ajout…" : "Ajouter"}
                  <ArrowRight className="ml-2 h-4 w-4" />
                </Button>
              </div>
            </CardFooter>
          </Card>
        )}

        {/* Step 3: Done */}
        {step === 3 && (
          <Card>
            <CardHeader className="text-center">
              <CheckCircle2 className="mx-auto h-16 w-16 text-primary mb-2" />
              <CardTitle className="text-2xl">Tout est prêt ! 🚀</CardTitle>
              <CardDescription className="mt-2">
                Votre cabinet est configuré. Vous pouvez modifier vos paramètres à tout moment.
              </CardDescription>
            </CardHeader>
            <CardFooter>
              <Button className="w-full" onClick={() => navigate("/dashboard")}>
                Accéder au tableau de bord <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </CardFooter>
          </Card>
        )}
      </div>
    </div>
  );
}
