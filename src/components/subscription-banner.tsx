import { Link } from "@tanstack/react-router";

import type { CurrentUser } from "@/lib/session";
import { STATE_HELP } from "@/lib/subscription";
import { cn } from "@/lib/utils";

/** Bandeau affiché quand l'espace n'est pas en plein fonctionnement (lecture seule, grâce, expiration). */
export function SubscriptionBanner({ user }: { user: CurrentUser }) {
  const state = user.subscription?.state;
  if (!state || state === "active") return null;
  const warning = state === "grace";
  return (
    <div
      role="status"
      className={cn(
        "print:hidden flex flex-wrap items-center justify-between gap-3 rounded-xl border px-4 py-3 text-[13px] shadow-card",
        warning ? "border-partial/40 bg-partial/10" : "border-late/40 bg-late/10",
      )}
    >
      <span>{STATE_HELP[state]}</span>
      <Link
        to="/abonnement"
        className="rounded-lg bg-primary px-3 py-1.5 text-[12px] font-semibold text-primary-foreground hover:bg-primary/90"
      >
        Gérer l'abonnement
      </Link>
    </div>
  );
}
