import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { ExternalLink, Globe, ShieldAlert } from "lucide-react";
import { getFiscalPortalLinks } from "@/lib/myminfinLinks";

interface FiscalPortalsCardProps {
  clientType: string;
  intervatAccess?: string | null;
  myminfinAccess?: string | null;
}

export default function FiscalPortalsCard({ clientType, intervatAccess, myminfinAccess }: FiscalPortalsCardProps) {
  const links = getFiscalPortalLinks(clientType);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base flex items-center gap-2">
          <Globe className="h-4 w-4" />
          Portails fiscaux
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        <Alert className="border-muted">
          <ShieldAlert className="h-4 w-4" />
          <AlertDescription className="text-xs">
            NexusFlow never stores eID PINs or itsme credentials. Portal links open official authentication flows in a new tab.
          </AlertDescription>
        </Alert>
        {links.map((link) => (
          <div key={link.label} className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="text-sm font-medium">{link.label}</p>
              <p className="text-xs text-muted-foreground">{link.description}</p>
              {link.label === "Intervat" && intervatAccess && (
                <Badge variant="outline" className="text-xs mt-1">{intervatAccess}</Badge>
              )}
              {link.label === "MyMinfin" && myminfinAccess && (
                <Badge variant="outline" className="text-xs mt-1">{myminfinAccess}</Badge>
              )}
            </div>
            <Button variant="outline" size="sm" className="shrink-0 gap-1.5" asChild>
              <a href={link.url} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3.5 w-3.5" />
                Ouvrir
              </a>
            </Button>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
