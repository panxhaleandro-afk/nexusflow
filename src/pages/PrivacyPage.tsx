import PublicNavbar from "@/components/PublicNavbar";
import PublicFooter from "@/components/PublicFooter";
import { usePageMeta } from "@/hooks/usePageMeta";

export default function PrivacyPage() {
  usePageMeta({ title: "Politique de confidentialité — NexusFlow", description: "Comment NexusFlow collecte, utilise et protège vos données personnelles conformément au RGPD." });
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <PublicNavbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-6 py-12">
        <h1 className="mb-8 text-3xl font-bold text-foreground">Politique de confidentialité</h1>
        <p className="mb-4 text-sm text-muted-foreground">Dernière mise à jour : 30 décembre 2026</p>

        <section className="space-y-4 text-foreground/90 [&_h2]:mb-3 [&_h2]:mt-8 [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:text-foreground [&_h3]:mb-2 [&_h3]:mt-6 [&_h3]:text-lg [&_h3]:font-medium [&_h3]:text-foreground [&_ul]:ml-6 [&_ul]:list-disc [&_ul]:space-y-1">
          <h2>1. Responsable du traitement</h2>
          <p>
            NexusFlow SRL<br />
            Avenue Louise 65, 1050 Bruxelles, Belgique<br />
            Numéro d'entreprise : BCE 0XXX.XXX.XXX<br />
            Email : <a href="mailto:info@b-entelechy.eu" className="text-primary hover:underline">info@b-entelechy.eu</a>
          </p>

          <h2>2. Données collectées</h2>
          <p>Nous collectons les catégories de données suivantes :</p>
          <ul>
            <li><strong>Données d'identification</strong> : nom, prénom, adresse email, numéro de téléphone</li>
            <li><strong>Données professionnelles</strong> : nom de société, numéro de TVA, numéro BCE, adresse professionnelle</li>
            <li><strong>Données de connexion</strong> : adresse IP, type de navigateur, horodatage des sessions</li>
            <li><strong>Données financières</strong> : factures, notes de crédit, relevés de temps</li>
            <li><strong>Documents</strong> : fichiers uploadés dans le cadre de la gestion de dossiers (KYC, mandats, etc.)</li>
          </ul>

          <h2>3. Bases légales et finalités</h2>
          <p>Nous traitons vos données sur les bases légales suivantes (art. 6 RGPD) :</p>
          <ul>
            <li><strong>Exécution du contrat</strong> (art. 6.1.b) : gestion de votre compte, facturation, suivi des dossiers clients</li>
            <li><strong>Obligation légale</strong> (art. 6.1.c) : obligations comptables, anti-blanchiment (loi du 18 septembre 2017), conservation des documents fiscaux</li>
            <li><strong>Intérêt légitime</strong> (art. 6.1.f) : amélioration du service, sécurité de la plateforme, journalisation d'audit</li>
            <li><strong>Consentement</strong> (art. 6.1.a) : cookies analytiques, communications marketing</li>
          </ul>

          <h2>4. Sous-traitants</h2>
          <p>Vos données sont traitées par les sous-traitants suivants, tous soumis à des accords de traitement (DPA) conformes au RGPD :</p>
          <ul>
            <li><strong>Hébergement & base de données</strong> : infrastructure cloud européenne (serveurs UE)</li>
            <li><strong>Authentification</strong> : service d'authentification intégré (serveurs UE)</li>
            <li><strong>Stockage de fichiers</strong> : stockage cloud sécurisé (serveurs UE)</li>
            <li><strong>Envoi d'e-mails</strong> : Resend (Plus Five Five, Inc., San Francisco, États-Unis). Les e-mails partent d'Irlande ; leurs données (adresses, contenu, statut d'envoi) sont conservées aux États-Unis, sous clauses contractuelles types</li>
          </ul>
          <p>Aucune donnée n'est transférée en dehors de l'Espace Économique Européen sans garanties appropriées (clauses contractuelles types, art. 46.2.c RGPD).</p>

          <h2>5. Documents transmis par lien et e-mails de votre comptable</h2>
          <p>Votre comptable ou conseiller fiscal peut utiliser NexusFlow pour vous demander des documents et vous informer de l'avancement de votre dossier. Il est alors responsable du traitement de vos données ; NexusFlow agit comme sous-traitant, sur ses instructions (art. 28 RGPD).</p>
          <ul>
            <li><strong>Données traitées</strong> : votre adresse e-mail, le contenu des e-mails et leur statut d'envoi, les fichiers que vous déposez, vos réponses et leur date.</li>
            <li><strong>Lien personnel</strong> : aucun compte n'est nécessaire. Toute personne qui possède le lien peut déposer un fichier ; ne le partagez donc pas. La page ne permet pas de consulter les fichiers déposés. Le lien cesse de fonctionner à la clôture de la demande et au plus tard 60 jours après la date demandée.</li>
            <li><strong>Accès</strong> : les fichiers sont accessibles aux personnes du cabinet chargées de votre dossier et aux responsables du cabinet.</li>
            <li><strong>Conservation</strong> : votre cabinet fixe la durée de conservation, selon ses obligations légales.</li>
            <li><strong>Vos droits</strong> : adressez-vous d'abord à votre cabinet. NexusFlow l'aide à répondre à votre demande.</li>
          </ul>

          <h2>6. Durées de conservation</h2>
          <ul>
            <li><strong>Données de compte</strong> : durée du contrat + 1 an après clôture</li>
            <li><strong>Données fiscales et comptables</strong> : 7 ans (obligation légale belge), ou plus longtemps pour les documents relatifs à des immeubles soumis à la révision de la TVA</li>
            <li><strong>Documents AML/KYC</strong> : 10 ans après la fin de la relation (loi anti-blanchiment)</li>
            <li><strong>Logs d'audit</strong> : 5 ans</li>
            <li><strong>Données de connexion</strong> : 12 mois</li>
          </ul>

          <h2>7. Vos droits</h2>
          <p>Conformément au RGPD, vous disposez des droits suivants :</p>
          <ul>
            <li><strong>Droit d'accès</strong> (art. 15) : obtenir une copie de vos données</li>
            <li><strong>Droit de rectification</strong> (art. 16) : corriger vos données inexactes</li>
            <li><strong>Droit à l'effacement</strong> (art. 17) : demander la suppression de vos données (sous réserve des obligations légales de conservation)</li>
            <li><strong>Droit à la portabilité</strong> (art. 20) : recevoir vos données dans un format structuré</li>
            <li><strong>Droit d'opposition</strong> (art. 21) : vous opposer au traitement basé sur l'intérêt légitime</li>
            <li><strong>Droit de retirer votre consentement</strong> à tout moment pour les traitements basés sur le consentement</li>
          </ul>
          <p>
            Pour exercer ces droits, contactez-nous à{" "}
            <a href="mailto:info@b-entelechy.eu" className="text-primary hover:underline">info@b-entelechy.eu</a>.
            Nous répondrons dans un délai de 30 jours.
          </p>

          <h2>8. Sécurité</h2>
          <p>
            Nous mettons en œuvre des mesures techniques et organisationnelles appropriées : chiffrement TLS en transit,
            chiffrement au repos, authentification multi-facteurs (MFA), contrôle d'accès basé sur les rôles (RBAC),
            journalisation d'audit, timeout d'inactivité, et sauvegardes automatiques.
          </p>

          <h2>9. Cookies</h2>
          <p>
            Notre utilisation des cookies est décrite dans notre{" "}
            <a href="/cookies" className="text-primary hover:underline">Politique Cookies</a>.
          </p>

          <h2>10. Réclamation</h2>
          <p>
            Si vous estimez que le traitement de vos données n'est pas conforme au RGPD, vous avez le droit d'introduire
            une réclamation auprès de l'<strong>Autorité de protection des données</strong> (APD) :<br />
            Rue de la Presse 35, 1000 Bruxelles —{" "}
            <a href="https://www.autoriteprotectiondonnees.be" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
              www.autoriteprotectiondonnees.be
            </a>
          </p>

          <h2>11. Modifications</h2>
          <p>
            Nous nous réservons le droit de modifier cette politique. Toute modification substantielle sera communiquée
            par email ou via une notification dans l'application.
          </p>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}
