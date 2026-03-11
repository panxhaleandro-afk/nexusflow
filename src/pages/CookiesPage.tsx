import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import { usePageMeta } from "@/hooks/usePageMeta";

export default function CookiesPage() {
  usePageMeta({ title: "Politique Cookies — NexusFlow", description: "Informations sur les cookies utilisés par NexusFlow et comment gérer vos préférences." });
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="mb-8 text-3xl font-bold text-foreground">Politique Cookies</h1>
        <p className="mb-4 text-sm text-muted-foreground">Dernière mise à jour : 11 mars 2026</p>

        <section className="space-y-4 text-foreground/90 [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_table]:w-full [&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:text-sm [&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-3 [&_th]:py-2 [&_th]:text-left [&_th]:text-sm [&_th]:font-medium [&_ul]:ml-6 [&_ul]:list-disc [&_ul]:space-y-1">
          <h2>1. Qu'est-ce qu'un cookie ?</h2>
          <p>
            Un cookie est un petit fichier texte déposé sur votre appareil lors de la visite d'un site web.
            Il permet au site de mémoriser certaines informations pour faciliter votre navigation.
          </p>

          <h2>2. Cookies utilisés</h2>

          <h3 className="mb-2 mt-6 text-lg font-medium text-foreground">Cookies strictement nécessaires</h3>
          <p>Ces cookies sont indispensables au fonctionnement du Service et ne peuvent pas être désactivés.</p>
          <table className="my-4">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Finalité</th>
                <th>Durée</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>sb-*-auth-token</td>
                <td>Session d'authentification</td>
                <td>Session / 7 jours</td>
              </tr>
              <tr>
                <td>cookie_consent</td>
                <td>Mémorisation de vos préférences cookies</td>
                <td>12 mois</td>
              </tr>
            </tbody>
          </table>

          <h3 className="mb-2 mt-6 text-lg font-medium text-foreground">Cookies analytiques (optionnels)</h3>
          <p>
            Ces cookies nous permettent de comprendre comment les visiteurs utilisent le Service afin de l'améliorer.
            Ils ne sont déposés qu'après votre consentement explicite.
          </p>
          <table className="my-4">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Finalité</th>
                <th>Durée</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={3} className="text-center text-muted-foreground italic">
                  Aucun cookie analytique n'est actuellement utilisé.
                </td>
              </tr>
            </tbody>
          </table>

          <h3 className="mb-2 mt-6 text-lg font-medium text-foreground">Cookies marketing (optionnels)</h3>
          <p>
            Ces cookies permettent d'afficher des publicités ciblées. Ils ne sont déposés qu'après votre consentement.
          </p>
          <table className="my-4">
            <thead>
              <tr>
                <th>Nom</th>
                <th>Finalité</th>
                <th>Durée</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={3} className="text-center text-muted-foreground italic">
                  Aucun cookie marketing n'est actuellement utilisé.
                </td>
              </tr>
            </tbody>
          </table>

          <h2>3. Gestion de vos préférences</h2>
          <p>
            Lors de votre première visite, une bannière vous permet de choisir les catégories de cookies que vous
            acceptez. Vous pouvez modifier vos préférences à tout moment en cliquant sur le lien « Gérer les cookies »
            dans le pied de page du site.
          </p>
          <p>
            Vous pouvez également configurer votre navigateur pour refuser tous les cookies. Notez toutefois que cela
            pourrait affecter le fonctionnement du Service.
          </p>

          <h2>4. Base légale</h2>
          <p>
            Conformément à la directive ePrivacy (2002/58/CE) transposée en droit belge par la loi du 13 juin 2005
            relative aux communications électroniques, les cookies strictement nécessaires sont déposés sans
            consentement. Tous les autres cookies nécessitent votre consentement préalable (opt-in).
          </p>

          <h2>5. Contact</h2>
          <p>
            Pour toute question relative à notre utilisation des cookies :<br />
            <a href="mailto:privacy@nexusflow.be" className="text-primary hover:underline">privacy@nexusflow.be</a>
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
