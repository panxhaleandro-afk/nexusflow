import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Cookie } from "lucide-react";

interface CookiePreferences {
  essential: true;
  analytics: boolean;
  marketing: boolean;
}

const STORAGE_KEY = "cookie_consent";

function getStoredPreferences(): CookiePreferences | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function storePreferences(prefs: CookiePreferences) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
}

export function resetCookieConsent() {
  localStorage.removeItem(STORAGE_KEY);
  window.dispatchEvent(new Event("cookie-consent-reset"));
}

export default function CookieConsent() {
  const [visible, setVisible] = useState(false);
  const { pathname } = useLocation();
  const [showPreferences, setShowPreferences] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [marketing, setMarketing] = useState(false);

  useEffect(() => {
    const stored = getStoredPreferences();
    if (!stored) {
      setVisible(true);
    }
    const onReset = () => setVisible(true);
    window.addEventListener("cookie-consent-reset", onReset);
    return () => window.removeEventListener("cookie-consent-reset", onReset);
  }, []);

  const accept = (prefs: CookiePreferences) => {
    storePreferences(prefs);
    setVisible(false);
    setShowPreferences(false);
  };

  const handleAcceptAll = () => accept({ essential: true, analytics: true, marketing: true });
  const handleRejectAll = () => accept({ essential: true, analytics: false, marketing: false });
  const handleSavePreferences = () => accept({ essential: true, analytics, marketing });

  // The upload page for clients uses no optional cookies, and on a phone the banner covers its buttons.
  if (pathname === "/depot" || !visible) return null;

  return (
    <>
      {/* Banner */}
      <div
        className="fixed inset-x-0 bottom-0 z-50 border-t bg-card p-4 shadow-lg sm:p-6"
        role="dialog"
        aria-label="Consentement cookies"
      >
        <div className="mx-auto flex max-w-4xl flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <Cookie className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
            <div className="space-y-1 text-sm text-foreground">
              <p className="font-medium">Ce site utilise des cookies</p>
              <p className="text-muted-foreground">
                Nous utilisons des cookies essentiels pour le fonctionnement du site. D'autres cookies optionnels
                nous aident à améliorer votre expérience.{" "}
                <Link to="/cookies" className="text-primary hover:underline">En savoir plus</Link>
              </p>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowPreferences(true)}>
              Gérer les préférences
            </Button>
            <Button variant="outline" size="sm" onClick={handleRejectAll}>
              Refuser
            </Button>
            <Button size="sm" onClick={handleAcceptAll}>
              Accepter tout
            </Button>
          </div>
        </div>
      </div>

      {/* Preferences modal */}
      <Dialog open={showPreferences} onOpenChange={setShowPreferences}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Préférences cookies</DialogTitle>
            <DialogDescription>
              Choisissez les catégories de cookies que vous acceptez.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="flex items-center justify-between rounded-md border border-border px-4 py-3">
              <div>
                <p className="text-sm font-medium text-foreground">Essentiels</p>
                <p className="text-xs text-muted-foreground">Nécessaires au fonctionnement du site</p>
              </div>
              <Switch checked disabled aria-label="Cookies essentiels (toujours activés)" />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border px-4 py-3">
              <div>
                <p className="text-sm font-medium text-foreground">Analytiques</p>
                <p className="text-xs text-muted-foreground">Nous aident à comprendre l'utilisation du site</p>
              </div>
              <Switch checked={analytics} onCheckedChange={setAnalytics} aria-label="Cookies analytiques" />
            </div>
            <div className="flex items-center justify-between rounded-md border border-border px-4 py-3">
              <div>
                <p className="text-sm font-medium text-foreground">Marketing</p>
                <p className="text-xs text-muted-foreground">Permettent d'afficher des publicités ciblées</p>
              </div>
              <Switch checked={marketing} onCheckedChange={setMarketing} aria-label="Cookies marketing" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleRejectAll}>Tout refuser</Button>
            <Button onClick={handleSavePreferences}>Enregistrer</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
