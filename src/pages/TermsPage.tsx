import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import { usePageMeta } from "@/hooks/usePageMeta";

export default function TermsPage() {
  usePageMeta({ title: "CGU — NexusFlow", description: "Conditions Générales d'Utilisation de la plateforme NexusFlow." });
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="mb-8 text-3xl font-bold text-foreground">Conditions Générales d'Utilisation</h1>
        <p className="mb-4 text-sm text-muted-foreground">Dernière mise à jour : 11 mars 2026</p>

        <section className="space-y-4 text-foreground/90 [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_ul]:ml-6 [&_ul]:list-disc [&_ul]:space-y-1">
          <h2>1. Objet</h2>
          <p>
            Les présentes Conditions Générales d'Utilisation (ci-après « CGU ») régissent l'accès et l'utilisation de la
            plateforme NexusFlow (ci-après « le Service »), éditée par NexusFlow SRL, Avenue Louise 65, 1050 Bruxelles,
            Belgique, inscrite à la BCE sous le numéro 0XXX.XXX.XXX.
          </p>
          <p>
            En créant un compte ou en utilisant le Service, vous acceptez sans réserve les présentes CGU.
          </p>

          <h2>2. Description du Service</h2>
          <p>
            NexusFlow est une plateforme SaaS de gestion de cabinet comptable belge, offrant notamment :
            la gestion de dossiers clients, le suivi des échéances fiscales et sociales, la facturation,
            le suivi du temps, la conformité AML/KYC, et la gestion documentaire.
          </p>

          <h2>3. Inscription et compte</h2>
          <ul>
            <li>L'inscription nécessite une adresse email valide et un mot de passe sécurisé.</li>
            <li>Vous êtes responsable de la confidentialité de vos identifiants de connexion.</li>
            <li>Vous vous engagez à fournir des informations exactes et à les maintenir à jour.</li>
            <li>Un compte est strictement personnel et ne peut être partagé ou cédé.</li>
          </ul>

          <h2>4. Abonnement et tarification</h2>
          <ul>
            <li>Le Service est proposé selon différentes formules d'abonnement (Starter, Pro, Enterprise).</li>
            <li>Les prix sont indiqués en euros, hors TVA (TVA belge de 21 % applicable).</li>
            <li>La facturation est mensuelle ou annuelle selon le plan choisi.</li>
            <li>Une période d'essai gratuite de 14 jours est proposée pour les nouveaux utilisateurs.</li>
            <li>En l'absence de résiliation avant la fin de la période, l'abonnement est reconduit tacitement.</li>
          </ul>

          <h2>5. Obligations de l'utilisateur</h2>
          <p>L'utilisateur s'engage à :</p>
          <ul>
            <li>Utiliser le Service conformément à sa destination et à la législation applicable</li>
            <li>Ne pas tenter de compromettre la sécurité ou l'intégrité du Service</li>
            <li>Ne pas stocker de contenus illicites, diffamatoires ou portant atteinte aux droits de tiers</li>
            <li>Respecter la réglementation applicable à sa profession (secret professionnel, déontologie comptable)</li>
          </ul>

          <h2>6. Propriété intellectuelle</h2>
          <p>
            L'ensemble du Service (logiciel, interface, textes, logos, bases de données) est protégé par le droit
            d'auteur et les droits de propriété intellectuelle. Toute reproduction, modification ou extraction non
            autorisée est interdite.
          </p>
          <p>
            Les données que vous saisissez dans le Service restent votre propriété. Vous nous accordez une licence
            limitée d'utilisation pour fournir le Service.
          </p>

          <h2>7. Protection des données</h2>
          <p>
            Le traitement de vos données personnelles est décrit dans notre{" "}
            <a href="/privacy" className="text-primary hover:underline">Politique de confidentialité</a>.
            NexusFlow agit en tant que sous-traitant au sens du RGPD pour les données de vos clients que vous
            saisissez dans la plateforme. Un accord de sous-traitance (DPA) est disponible sur demande.
          </p>

          <h2>8. Disponibilité et maintenance</h2>
          <ul>
            <li>NexusFlow s'efforce d'assurer une disponibilité de 99,9 % du Service.</li>
            <li>Des interruptions planifiées pour maintenance seront communiquées à l'avance.</li>
            <li>NexusFlow ne saurait être tenue responsable d'interruptions dues à des cas de force majeure.</li>
          </ul>

          <h2>9. Responsabilité</h2>
          <ul>
            <li>Le Service est fourni « en l'état ». NexusFlow ne garantit pas que le Service répondra à tous vos besoins spécifiques.</li>
            <li>NexusFlow n'est pas responsable des décisions prises sur base des informations affichées dans le Service.</li>
            <li>La responsabilité totale de NexusFlow est limitée au montant des abonnements payés au cours des 12 derniers mois.</li>
            <li>NexusFlow ne saurait être tenue responsable des dommages indirects (perte de données, manque à gagner).</li>
          </ul>

          <h2>10. Résiliation</h2>
          <ul>
            <li>Vous pouvez résilier votre abonnement à tout moment depuis les paramètres de votre compte.</li>
            <li>La résiliation prend effet à la fin de la période de facturation en cours.</li>
            <li>Après résiliation, vos données sont conservées pendant 30 jours avant suppression définitive (sauf obligations légales de conservation).</li>
            <li>NexusFlow se réserve le droit de suspendre ou résilier un compte en cas de violation des présentes CGU.</li>
          </ul>

          <h2>11. Droit applicable et juridiction</h2>
          <p>
            Les présentes CGU sont régies par le droit belge. Tout litige relatif à leur interprétation ou
            exécution relève de la compétence exclusive des tribunaux de l'arrondissement judiciaire de Bruxelles.
          </p>

          <h2>12. Modifications</h2>
          <p>
            NexusFlow se réserve le droit de modifier les présentes CGU. Les utilisateurs seront informés par email
            ou notification dans l'application au moins 30 jours avant l'entrée en vigueur des modifications.
            L'utilisation continue du Service après cette date vaut acceptation des nouvelles conditions.
          </p>

          <h2>13. Contact</h2>
          <p>
            Pour toute question relative aux présentes CGU :<br />
            NexusFlow SRL — <a href="mailto:info@b-entelechy.eu" className="text-primary hover:underline">info@b-entelechy.eu</a><br />
            Avenue Louise 65, 1050 Bruxelles, Belgique
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
