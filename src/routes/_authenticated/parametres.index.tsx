import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  INPUT_CLASS,
  LoadingBlock,
  PageHeader,
  Panel,
  Section,
} from "@/components/kit";
import { ChangePasswordButton } from "@/components/change-password-button";
import { CURRENT_USER_KEY, useCurrentUser } from "@/lib/session";
import { ROLE_LABELS } from "@/lib/roles";
import { optionalString, organizationSchema, parseOrThrow } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/parametres/")({
  head: () => ({ meta: [{ title: "Paramètres" }] }),
  component: SettingsPage,
});

function SettingsPage() {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const org = user?.organization ?? null;

  const save = useMutation({
    mutationFn: async (input: {
      id: string;
      name: string;
      phone: string | null;
      email: string | null;
      address: string | null;
    }) => {
      const { id, ...fields } = input;
      const { error } = await supabase.from("organizations").update(fields).eq("id", id);
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Informations enregistrées.");
      queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
    },
    onError: (err: Error) => toast.error("Enregistrement impossible", { description: err.message }),
  });

  if (!user || !org) return <LoadingBlock />;
  const orgId = org.id;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    try {
      const v = parseOrThrow(organizationSchema, {
        name: String(form.get("name") ?? ""),
        phone: optionalString(form.get("phone")),
        email: optionalString(form.get("email")),
        address: optionalString(form.get("address")),
      });
      save.mutate({
        id: orgId,
        name: v.name,
        phone: v.phone ?? null,
        email: v.email ? v.email : null,
        address: v.address ?? null,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Données invalides.");
    }
  }

  return (
    <div className="space-y-8">
      <PageHeader title="Paramètres" subtitle="Informations de votre espace et de votre compte." />

      <Section title="Mon espace">
        <Panel>
          {/* key : le formulaire se réinitialise quand les données sont rechargées */}
          <form key={org.updated_at} onSubmit={onSubmit} className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label htmlFor="name" className="label-caps">
                Nom de l'espace *
              </label>
              <input
                id="name"
                name="name"
                required
                maxLength={200}
                defaultValue={org.name}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="phone" className="label-caps">
                Téléphone
              </label>
              <input
                id="phone"
                name="phone"
                type="tel"
                maxLength={50}
                defaultValue={org.phone ?? ""}
                className={INPUT_CLASS}
              />
            </div>
            <div>
              <label htmlFor="email" className="label-caps">
                E-mail de contact
              </label>
              <input
                id="email"
                name="email"
                type="email"
                maxLength={200}
                defaultValue={org.email ?? ""}
                className={INPUT_CLASS}
              />
            </div>
            <div className="md:col-span-2">
              <label htmlFor="address" className="label-caps">
                Adresse
              </label>
              <input
                id="address"
                name="address"
                maxLength={300}
                defaultValue={org.address ?? ""}
                className={INPUT_CLASS}
              />
            </div>
            <div className="md:col-span-2">
              <button type="submit" disabled={save.isPending} className={BUTTON_CLASS}>
                {save.isPending ? "Enregistrement…" : "Enregistrer"}
              </button>
            </div>
          </form>
        </Panel>
      </Section>

      <Section title="Mon compte">
        <Panel>
          <dl className="grid gap-3 text-[13px] md:grid-cols-3">
            <div>
              <dt className="label-caps">Nom</dt>
              <dd className="mt-1">{user.fullName}</dd>
            </div>
            <div>
              <dt className="label-caps">E-mail</dt>
              <dd className="mt-1">{user.email}</dd>
            </div>
            <div>
              <dt className="label-caps">Rôle</dt>
              <dd className="mt-1">{ROLE_LABELS.owner}</dd>
            </div>
          </dl>
          <ChangePasswordButton className="mt-4 rounded-md border px-3 py-1.5 text-[13px]" />
        </Panel>
      </Section>
    </div>
  );
}
