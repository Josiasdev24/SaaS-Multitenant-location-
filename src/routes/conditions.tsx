import { createFileRoute } from "@tanstack/react-router";

import { LegalPage, Section2 } from "@/components/legal-page";

export const Route = createFileRoute("/conditions")({
  head: () => ({ meta: [{ title: "Conditions d'utilisation" }] }),
  component: TermsPage,
});

function TermsPage() {
  return (
    <LegalPage title="Conditions d'utilisation" updated="6 décembre 2026">
      <Section2 title="1. Le service">
        <p>
          Ce service est un logiciel en ligne qui aide un propriétaire à gérer ses biens
          immobiliers : propriétés, logements, locataires, baux, loyers, paiements, charges,
          dépenses, maintenance et documents. Un compte correspond à un propriétaire et à un espace
          de travail.
        </p>
      </Section2>
      <Section2 title="2. Abonnement et paiement">
        <ul>
          <li>L'accès complet est soumis à un abonnement mensuel, exprimé en FCFA.</li>
          <li>
            Le paiement est vérifié manuellement. Tant que votre paiement n'est pas validé, votre
            espace reste en lecture seule.
          </li>
          <li>
            À l'échéance, une courte période de grâce peut s'appliquer ; au-delà, l'espace repasse
            en lecture seule jusqu'au renouvellement. Vos données ne sont pas supprimées pour autant.
          </li>
        </ul>
      </Section2>
      <Section2 title="3. Vos données">
        <p>
          Les informations que vous saisissez (biens, locataires, paiements, documents) vous
          appartiennent. Vous êtes responsable de leur exactitude et de leur licéité, notamment
          pour les informations personnelles de vos locataires que vous choisissez d'enregistrer.
        </p>
      </Section2>
      <Section2 title="4. Votre compte">
        <ul>
          <li>Gardez votre mot de passe confidentiel et ne le partagez pas.</li>
          <li>
            Vous êtes responsable de l'activité réalisée depuis votre compte. Signalez sans délai
            tout accès que vous ne reconnaissez pas.
          </li>
        </ul>
      </Section2>
      <Section2 title="5. Utilisation acceptable">
        <p>
          Il est interdit d'utiliser le service pour des activités illégales, de chercher à accéder
          aux données d'un autre client, ou de perturber le fonctionnement de la plateforme. Un
          compte peut être suspendu en cas de manquement.
        </p>
      </Section2>
      <Section2 title="6. Responsabilité">
        <p>
          Le service est fourni pour faciliter votre gestion ; il ne remplace ni un conseil
          juridique, ni un conseil comptable. Les quittances et documents générés doivent être
          vérifiés par vos soins. Nous faisons le maximum pour assurer la disponibilité du
          service, sans pouvoir garantir l'absence totale d'interruption.
        </p>
      </Section2>
      <Section2 title="7. Résiliation">
        <p>
          Vous pouvez cesser d'utiliser le service à tout moment en ne renouvelant pas votre
          abonnement. Pour demander la suppression de votre compte et de vos données, utilisez les
          coordonnées indiquées sur la page « Abonnement » de votre espace.
        </p>
      </Section2>
      <Section2 title="8. Évolution des conditions">
        <p>
          Ces conditions peuvent évoluer. La date de mise à jour figure en haut de cette page ;
          continuer à utiliser le service après une modification vaut acceptation.
        </p>
      </Section2>
    </LegalPage>
  );
}
