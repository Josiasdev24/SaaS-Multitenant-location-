import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { Session } from "@supabase/supabase-js";

import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

/** États d'abonnement calculés par la base (fonction my_subscription). */
export type SubscriptionState = "pending" | "active" | "grace" | "expired" | "suspended";

export type OrganizationInfo = Database["public"]["Tables"]["organizations"]["Row"];

type SubscriptionRow = Database["public"]["Functions"]["my_subscription"]["Returns"][number];
export type SubscriptionInfo = Omit<SubscriptionRow, "state"> & { state: SubscriptionState };

export type CurrentUser = {
  userId: string;
  email: string;
  fullName: string;
  /** Administrateur de la plateforme (espace /plateforme). */
  isSuperAdmin: boolean;
  /** Organisation du propriétaire ; null s'il n'en a pas encore, ou si elle est suspendue. */
  organization: OrganizationInfo | null;
  /** Le compte a une organisation mais la plateforme l'a suspendue : accès nul. */
  accountSuspended: boolean;
  subscription: SubscriptionInfo | null;
  /** Écriture permise : abonnement actif ou en période de grâce (la base l'impose aussi). */
  canWrite: boolean;
};

export const CURRENT_USER_KEY = ["current-user"] as const;

export function useSession() {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      setReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
    });
    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  return { session, ready };
}

/** Charge le profil, l'organisation et l'abonnement de l'utilisateur connecté. */
export function useCurrentUser() {
  return useQuery<CurrentUser | null>({
    queryKey: CURRENT_USER_KEY,
    staleTime: 60 * 1000,
    queryFn: async () => {
      const { data: auth } = await supabase.auth.getUser();
      const user = auth.user;
      if (!user) return null;

      const [profileRes, superRes, memberRes] = await Promise.all([
        supabase.from("profiles").select("full_name, email").eq("id", user.id).maybeSingle(),
        supabase.rpc("is_super_admin"),
        // Filtre explicite : le super-administrateur voit tous les membres, pas seulement le sien.
        supabase
          .from("organization_members")
          .select("organization_id")
          .eq("user_id", user.id)
          .eq("status", "active")
          .maybeSingle(),
      ]);
      if (profileRes.error) throw new Error(profileRes.error.message);
      if (superRes.error) throw new Error(superRes.error.message);
      if (memberRes.error) throw new Error(memberRes.error.message);

      const orgId = memberRes.data?.organization_id ?? null;
      let organization: OrganizationInfo | null = null;
      let subscription: SubscriptionInfo | null = null;

      if (orgId) {
        // Une organisation suspendue par la plateforme n'est plus lisible : organization reste null.
        const orgRes = await supabase
          .from("organizations")
          .select("*")
          .eq("id", orgId)
          .maybeSingle();
        if (orgRes.error) throw new Error(orgRes.error.message);
        organization = orgRes.data;

        if (organization) {
          const subRes = await supabase.rpc("my_subscription");
          if (subRes.error) throw new Error(subRes.error.message);
          const row = subRes.data?.[0];
          if (row) subscription = { ...row, state: row.state as SubscriptionState };
        }
      }

      const state = subscription?.state ?? null;
      return {
        userId: user.id,
        email: profileRes.data?.email ?? user.email ?? "",
        fullName: profileRes.data?.full_name || user.email || "Utilisateur",
        isSuperAdmin: superRes.data === true,
        organization,
        accountSuspended: orgId !== null && organization === null,
        subscription,
        canWrite: state === "active" || state === "grace",
      };
    },
  });
}
