import { createFileRoute } from "@tanstack/react-router";
import { useRef } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  BUTTON_OUTLINE_CLASS,
  INPUT_CLASS,
  LoadingBlock,
  PageHeader,
  Panel,
  Section,
} from "@/components/kit";
import { Logo } from "@/components/logo";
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

  const fileInput = useRef<HTMLInputElement>(null);

  const uploadLogo = useMutation({
    mutationFn: async (input: { orgId: string; oldPath: string | null; file: File }) => {
      const { orgId: id, oldPath, file } = input;
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type))
        throw new Error("Format non accepté : JPG, PNG ou WebP.");
      if (file.size > 2 * 1024 * 1024) throw new Error("Le logo dépasse 2 Mo.");
      const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
      const path = `${id}/logo-${crypto.randomUUID()}.${ext}`;
      const up = await supabase.storage
        .from("org-logos")
        .upload(path, file, { contentType: file.type });
      if (up.error) throw new Error(up.error.message);
      const { error } = await supabase
        .from("organizations")
        .update({ logo_url: path })
        .eq("id", id);
      if (error) {
        await supabase.storage.from("org-logos").remove([path]);
        throw new Error(error.message);
      }
      if (oldPath) await supabase.storage.from("org-logos").remove([oldPath]);
    },
    onSuccess: () => {
      toast.success("Logo enregistré.");
      queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
    },
    onError: (e: Error) => toast.error("Logo impossible", { description: e.message }),
  });

  const removeLogo = useMutation({
    mutationFn: async (input: { orgId: string; path: string }) => {
      const { error } = await supabase
        .from("organizations")
        .update({ logo_url: null })
        .eq("id", input.orgId);
      if (error) throw new Error(error.message);
      await supabase.storage.from("org-logos").remove([input.path]);
    },
    onSuccess: () => {
      toast.success("Logo retiré.");
      queryClient.invalidateQueries({ queryKey: CURRENT_USER_KEY });
    },
    onError: (e: Error) => toast.error("Opération impossible", { description: e.message }),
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

      <Section title="Logo">
        <Panel>
          <div className="flex flex-wrap items-center gap-4">
            <Logo
              className="h-16 w-16"
              initialsClassName="text-lg"
              name={org.name}
              logoPath={org.logo_url}
            />
            <div className="space-y-2">
              <p className="text-[13px] text-muted-foreground">
                Affiché dans le menu et sur les reçus et rapports imprimés. JPG, PNG ou WebP, 2 Mo
                maximum.
              </p>
              <input
                ref={fileInput}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) uploadLogo.mutate({ orgId, oldPath: org.logo_url, file });
                }}
              />
              <div className="flex gap-2">
                <button
                  className={BUTTON_OUTLINE_CLASS}
                  disabled={uploadLogo.isPending}
                  onClick={() => fileInput.current?.click()}
                >
                  {uploadLogo.isPending
                    ? "Envoi…"
                    : org.logo_url
                      ? "Changer le logo"
                      : "Ajouter un logo"}
                </button>
                {org.logo_url ? (
                  <button
                    className={BUTTON_OUTLINE_CLASS}
                    disabled={removeLogo.isPending}
                    onClick={() =>
                      org.logo_url &&
                      window.confirm("Retirer le logo ?") &&
                      removeLogo.mutate({ orgId, path: org.logo_url })
                    }
                  >
                    Retirer
                  </button>
                ) : null}
              </div>
            </div>
          </div>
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
