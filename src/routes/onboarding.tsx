import { useState } from "react";
import { createFileRoute, Navigate, redirect, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { BUTTON_CLASS, INPUT_CLASS, LoadingBlock } from "@/components/kit";
import { CURRENT_USER_KEY, useCurrentUser } from "@/lib/session";
import { optionalString, organizationSchema, parseOrThrow } from "@/lib/validation";

export const Route = createFileRoute("/onboarding")({
  ssr: false,
  head: () => ({ meta: [{ title: "Créer mon espace" }, { name: "robots", content: "noindex" }] }),
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
  },
  component: OnboardingPage,
});

function OnboardingPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: user, isPending, error } = useCurrentUser();
  const [busy, setBusy] = useState(false);

  if (isPending)
    return (
      <div className="p-8">
        <LoadingBlock />
      </div>
    );
  if (error) return <div className="p-8 text-[14px] text-late">Erreur : {error.message}</div>;
  if (user?.organization || user?.accountSuspended) return <Navigate to="/abonnement" replace />;

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    let values;
    try {
      values = parseOrThrow(organizationSchema, {
        name: String(form.get("name") ?? ""),
        phone: optionalString(form.get("phone")),
        email: optionalString(form.get("email")),
        address: optionalString(form.get("address")),
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Données invalides.");
      return;
    }
    setBusy(true);
    const args: { p_name: string; p_phone?: string; p_email?: string; p_address?: string } = {
      p_name: values.name,
    };
    if (values.phone) args.p_phone = values.phone;
    if (values.email) args.p_email = values.email;
    if (values.address) args.p_address = values.address;
    const { error: rpcError } = await supabase.rpc("create_organization", args);
    if (rpcError) {
      setBusy(false);
      toast.error("Création impossible", { description: rpcError.message });
      return;
    }
    await queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
    setBusy(false);
    toast.success("Votre espace est créé.");
    navigate({ to: "/abonnement", replace: true });
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
      <form
        onSubmit={submit}
        className="w-full max-w-md space-y-4 rounded-lg border border-border bg-card p-6"
      >
        <h1 className="font-serif text-[26px] tracking-tight text-brand-blue">Créer mon espace</h1>
        <p className="text-[13px] text-muted-foreground">
          Donnez un nom à votre espace (votre nom ou celui de votre société). Vous pourrez le
          modifier plus tard.
        </p>
        <div>
          <label htmlFor="name" className="label-caps">
            Nom de l'espace *
          </label>
          <input id="name" name="name" required maxLength={200} className={INPUT_CLASS} />
        </div>
        <div>
          <label htmlFor="phone" className="label-caps">
            Téléphone
          </label>
          <input id="phone" name="phone" type="tel" maxLength={50} className={INPUT_CLASS} />
        </div>
        <div>
          <label htmlFor="email" className="label-caps">
            E-mail de contact
          </label>
          <input id="email" name="email" type="email" maxLength={200} className={INPUT_CLASS} />
        </div>
        <div>
          <label htmlFor="address" className="label-caps">
            Adresse
          </label>
          <input id="address" name="address" maxLength={300} className={INPUT_CLASS} />
        </div>
        <button type="submit" disabled={busy} className={`${BUTTON_CLASS} w-full`}>
          {busy ? "Création…" : "Créer mon espace"}
        </button>
        <button
          type="button"
          onClick={() => supabase.auth.signOut().then(() => window.location.assign("/auth"))}
          className="text-[13px] text-muted-foreground underline underline-offset-2"
        >
          Se déconnecter
        </button>
      </form>
    </div>
  );
}
