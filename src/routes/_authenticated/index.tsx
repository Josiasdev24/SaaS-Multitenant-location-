import { createFileRoute, redirect } from "@tanstack/react-router";

// Le tableau de bord arrive en Phase 4 (avec de vraies données). D'ici là, l'accueil est l'abonnement.
export const Route = createFileRoute("/_authenticated/")({
  beforeLoad: () => {
    throw redirect({ to: "/abonnement", replace: true });
  },
});
