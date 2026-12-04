import { createFileRoute, Navigate, Outlet, redirect } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";
import { AppShell } from "@/components/app-shell";
import { useCurrentUser } from "@/lib/session";
import { ErrorBlock, LoadingBlock } from "@/components/kit";
import { ChangePasswordButton } from "@/components/change-password-button";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AuthenticatedLayout,
});

function AuthenticatedLayout() {
  const { data: user, isPending, error } = useCurrentUser();

  if (isPending) {
    return (
      <div className="p-8">
        <LoadingBlock label="Chargement de la session…" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="space-y-4 p-8">
        <ErrorBlock message={error.message} />
        <button
          className="rounded-md border px-3 py-1.5 text-[13px]"
          onClick={() => supabase.auth.signOut().then(() => window.location.assign("/auth"))}
        >
          Se déconnecter
        </button>
      </div>
    );
  }

  if (!user) return <Navigate to="/auth" replace />;

  if (user.accountSuspended) {
    return (
      <div className="p-8 text-[14px]">
        <p className="font-medium">Ce compte est suspendu par la plateforme.</p>
        <p className="mt-2 text-muted-foreground">Contactez la plateforme pour le réactiver.</p>
        <ChangePasswordButton className="mt-4 mr-2 rounded-md border px-3 py-1.5" />
        <button
          className="mt-4 rounded-md border px-3 py-1.5"
          onClick={() => supabase.auth.signOut().then(() => window.location.assign("/auth"))}
        >
          Se déconnecter
        </button>
      </div>
    );
  }

  if (!user.organization) {
    return <Navigate to={user.isSuperAdmin ? "/plateforme" : "/onboarding"} replace />;
  }

  return (
    <AppShell user={user}>
      <Outlet />
    </AppShell>
  );
}
