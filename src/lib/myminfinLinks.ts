/**
 * Belgian fiscal portal deep-link utilities.
 * Generates contextual URLs to Intervat, MyMinfin, Biztax and BNB portals.
 */

export interface FiscalPortalLink {
  label: string;
  description: string;
  url: string;
  /** Only show for these client types; omit = show for all */
  clientTypes?: ("business" | "physical_person")[];
}

/** Static portal links contextual to Belgian tax practice */
export function getFiscalPortalLinks(clientType: string): FiscalPortalLink[] {
  const isBusiness = clientType === "business";

  const links: FiscalPortalLink[] = [
    {
      label: "Intervat",
      description: "Déclarations TVA périodiques, listings clients, relevés intracommunautaires",
      url: "https://idp.iamfas.belgium.be/fas/XUI/?spEntityID=fediam.minfin.fgov.be&service=fas&goto=https://idp.iamfas.belgium.be:443/am/saml2/continue/metaAlias/fas2/idp",
      clientTypes: ["business"],
    },
    {
      label: "MyMinfin",
      description: isBusiness
        ? "Portail fiscal — consultation des avertissements-extraits de rôle"
        : "Portail fiscal — déclaration IPP, avertissements-extraits de rôle",
      url: "https://eservices.minfin.fgov.be/myminfin-web/pages/fiscaldata",
    },
    {
      label: "Biztax",
      description: "Déclaration à l'impôt des sociétés (ISOC)",
      url: "https://finances.belgium.be/fr/E-services/biztax/",
      clientTypes: ["business"],
    },
    {
      label: "BNB — Comptes annuels",
      description: "Dépôt des comptes annuels à la Banque Nationale",
      url: "https://www.nbb.be/fr/centrale-des-bilans",
      clientTypes: ["business"],
    },
    {
      label: "ONSS / RSZ",
      description: "Déclarations sociales et cotisations patronales",
      url: "https://www.socialsecurity.be/",
      clientTypes: ["business"],
    },
  ];

  return links.filter(
    (l) => !l.clientTypes || l.clientTypes.includes(clientType as any)
  );
}
