import { createFileRoute } from "@tanstack/react-router";

import { LegalPage, Section2 } from "@/components/legal-page";

export const Route = createFileRoute("/confidentialite")({
  head: () => ({ meta: [{ title: "Politique de confidentialité" }] }),
  component: PrivacyPage,
});

function PrivacyPage() {
  return (
    <LegalPage title="Politique de confidentialité" updated="6 décembre 2026">
      <Section2 title="1. Données concernées">
        <ul>
          <li>Votre compte : nom, adresse e-mail et mot de passe (stocké sous forme chiffrée).</li>
          <li>
            Les données que vous saisissez : propriétés, logements, photos, locataires et leurs
            coordonnées, baux, loyers, paiements, dépenses, demandes de maintenance, documents.
          </li>
          <li>Les informations d'abonnement et de paiement de votre abonnement.</li>
        </ul>
      </Section2>
      <Section2 title="2. Pourquoi nous les utilisons">
        <p>
          Uniquement pour faire fonctionner le service : vous connecter, afficher et calculer vos
          informations, générer vos reçus, gérer votre abonnement et vous envoyer les messages
          indispensables (confirmation d'adresse, réinitialisation du mot de passe).
        </p>
      </Section2>
      <Section2 title="3. Séparation entre clients">
        <p>
          Chaque propriétaire dispose d'un espace séparé. La séparation est appliquée au niveau de
          la base de données : un autre client ne peut pas lire vos données. L'administration de la
          plateforme gère les comptes et les abonnements, mais n'accède pas au contenu de votre
          gestion (biens, locataires, paiements, fichiers).
        </p>
      </Section2>
      <Section2 title="4. Partage">
        <p>
          Vos données ne sont ni vendues ni utilisées à des fins publicitaires. Elles sont
          hébergées chez des prestataires techniques nécessaires au service (hébergement de
          l'application et de la base de données).
        </p>
      </Section2>
      <Section2 title="5. Données de vos locataires">
        <p>
          Vous enregistrez des informations sur vos locataires sous votre responsabilité. Ne
          saisissez que ce qui est utile à la gestion locative et informez vos locataires de leur
          enregistrement.
        </p>
      </Section2>
      <Section2 title="6. Conservation et suppression">
        <p>
          Vos données sont conservées tant que votre compte existe. Vous pouvez demander leur
          suppression avec les coordonnées indiquées sur la page « Abonnement » de votre espace.
          Certains enregistrements financiers (paiements) ne sont pas modifiables : une
          annulation est tracée plutôt qu'effacée.
        </p>
      </Section2>
      <Section2 title="7. Vos droits">
        <p>
          Vous pouvez consulter, corriger et exporter vos informations depuis votre espace, et
          demander leur suppression. Pour toute question sur vos données, utilisez les
          coordonnées indiquées sur la page « Abonnement ».
        </p>
      </Section2>
    </LegalPage>
  );
}
