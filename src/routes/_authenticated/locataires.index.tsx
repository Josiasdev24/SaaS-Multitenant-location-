import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Mail, MessageCircle, Phone, Search, Users } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  Avatar,
  BUTTON_CLASS,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { throwIfError } from "@/lib/db-errors";
import { ID_TYPES, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { TENANTS_KEY } from "@/lib/query-keys";
import { useCurrentUser } from "@/lib/session";
import { emptyToNull, formToObject, parseOrThrow, tenantSchema } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/locataires/")({
  head: () => ({ meta: [{ title: "Locataires" }] }),
  component: TenantsPage,
});

/** Lien WhatsApp si le numéro est au format international (+228… ou 00228…). */
function whatsappLink(phone: string | null): string | null {
  if (!phone) return null;
  const trimmed = phone.trim();
  if (!trimmed.startsWith("+") && !trimmed.startsWith("00")) return null;
  const digits = trimmed.replace(/\D/g, "").replace(/^00/, "");
  return digits.length >= 8 ? `https://wa.me/${digits}` : null;
}

function TenantsPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const [dialog, setDialog] = useState<{ id: string | null } | null>(null);
  const [search, setSearch] = useState("");

  const tenants = useQuery({
    queryKey: TENANTS_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.from("tenants").select("*").order("full_name");
      throwIfError(error);
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: async (input: { id: string | null; form: FormData }) => {
      const v = parseOrThrow(tenantSchema, formToObject(input.form));
      const row = emptyToNull(v);
      const { error } = input.id
        ? await supabase.from("tenants").update(row).eq("id", input.id)
        : await supabase.from("tenants").insert(row);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Locataire enregistré.");
      setDialog(null);
      queryClient.invalidateQueries({ queryKey: TENANTS_KEY });
    },
    onError: (e: Error) => toast.error("Enregistrement impossible", { description: e.message }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("tenants").delete().eq("id", id);
      throwIfError(error, {
        onForeignKey:
          "Suppression impossible : ce locataire a un historique de baux ou de paiements.",
      });
    },
    onSuccess: () => {
      toast.success("Locataire supprimé.");
      queryClient.invalidateQueries({ queryKey: TENANTS_KEY });
    },
    onError: (e: Error) => toast.error("Suppression impossible", { description: e.message }),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (tenants.data ?? []).filter(
      (t) => !q || `${t.full_name} ${t.phone ?? ""} ${t.email ?? ""}`.toLowerCase().includes(q),
    );
  }, [tenants.data, search]);
  const pager = usePagination(rows, 20);
  const editing = dialog?.id ? (tenants.data ?? []).find((t) => t.id === dialog.id) : undefined;
  const ro = { disabled: !canWrite, title: canWrite ? undefined : "Espace en lecture seule" };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Locataires"
        subtitle="Vos locataires et leurs coordonnées."
        right={
          <button className={BUTTON_CLASS} {...ro} onClick={() => setDialog({ id: null })}>
            Ajouter un locataire
          </button>
        }
      />
      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
          aria-hidden="true"
        />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher (nom, téléphone, e-mail)…"
          aria-label="Rechercher un locataire"
          className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-[14px]"
        />
      </div>
      {tenants.isPending ? <LoadingBlock /> : null}
      {tenants.error ? <ErrorBlock message={tenants.error.message} /> : null}
      {tenants.data ? (
        pager.pageItems.length === 0 ? (
          <EmptyState
            icon={Users}
            title={search ? "Aucun résultat" : "Ajoutez votre premier locataire"}
            description={
              search
                ? "Essayez un autre nom ou numéro."
                : "Enregistrez son nom et son téléphone : vous pourrez ensuite l'associer à un logement par un bail."
            }
            action={
              !search && canWrite ? (
                <button className={BUTTON_CLASS} onClick={() => setDialog({ id: null })}>
                  Ajouter un locataire
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pager.pageItems.map((t) => {
                const wa = whatsappLink(t.phone);
                return (
                  <li
                    key={t.id}
                    className="flex flex-col gap-4 rounded-xl border border-border bg-card p-4 shadow-card"
                  >
                    <div className="flex items-center gap-3">
                      <Avatar name={t.full_name} className="h-11 w-11 text-[13px]" />
                      <div className="min-w-0">
                        <h2 className="truncate text-[15px] font-bold tracking-tight">{t.full_name}</h2>
                        <p className="truncate text-[13px] text-muted-foreground">
                          {t.identification_number
                            ? `${labelOf(ID_TYPES, t.identification_type)} ${t.identification_number}`
                            : "Pièce d'identité non renseignée"}
                        </p>
                      </div>
                    </div>
                    <dl className="space-y-1.5 text-[13px]">
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
                        <dt className="sr-only">Téléphone</dt>
                        <dd className="num truncate">{t.phone ?? "—"}</dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <Mail className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
                        <dt className="sr-only">E-mail</dt>
                        <dd className="truncate">{t.email ?? "—"}</dd>
                      </div>
                    </dl>
                    <div className="mt-auto flex flex-wrap items-center gap-2 border-t border-border pt-3">
                      {t.phone ? (
                        <a
                          href={`tel:${t.phone.replace(/[^\d+]/g, "")}`}
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input px-3 text-[13px] font-medium hover:bg-muted"
                        >
                          <Phone className="h-4 w-4" aria-hidden="true" /> Appeler
                        </a>
                      ) : null}
                      {wa ? (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-input px-3 text-[13px] font-medium hover:bg-muted"
                        >
                          <MessageCircle className="h-4 w-4" aria-hidden="true" /> WhatsApp
                        </a>
                      ) : null}
                      <span className="ml-auto flex items-center gap-3">
                        <button
                          className="text-[13px] font-medium text-primary hover:underline disabled:opacity-40"
                          {...ro}
                          onClick={() => setDialog({ id: t.id })}
                        >
                          Modifier
                        </button>
                        <button
                          className="text-[13px] font-medium text-late hover:underline disabled:opacity-40"
                          {...ro}
                          onClick={() =>
                            window.confirm(`Supprimer « ${t.full_name} » ?`) && remove.mutate(t.id)
                          }
                        >
                          Supprimer
                        </button>
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
              <span>{pager.totalItems} locataire(s)</span>
              <Pagination
                page={pager.page}
                totalPages={pager.totalPages}
                onPageChange={pager.setPage}
              />
            </div>
          </>
        )
      ) : null}

      <FormDialog
        key={`t-${dialog?.id ?? "new"}-${dialog !== null}`}
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={editing ? "Modifier le locataire" : "Nouveau locataire"}
        onSubmit={(form) => dialog && save.mutate({ id: dialog.id, form })}
        busy={save.isPending}
      >
        <TextField
          label="Nom complet *"
          name="full_name"
          required
          maxLength={200}
          defaultValue={editing?.full_name ?? ""}
          wide
        />
        <TextField
          label="Téléphone"
          name="phone"
          type="tel"
          maxLength={50}
          defaultValue={editing?.phone ?? ""}
        />
        <TextField
          label="E-mail"
          name="email"
          type="email"
          maxLength={200}
          defaultValue={editing?.email ?? ""}
        />
        <TextField
          label="Adresse"
          name="address"
          maxLength={300}
          defaultValue={editing?.address ?? ""}
          wide
        />
        <SelectField
          label="Pièce d'identité"
          name="identification_type"
          options={ID_TYPES}
          placeholder="—"
          defaultValue={editing?.identification_type ?? ""}
        />
        <TextField
          label="Numéro de la pièce"
          name="identification_number"
          maxLength={100}
          defaultValue={editing?.identification_number ?? ""}
        />
        <TextField
          label="Contact d'urgence"
          name="emergency_contact"
          maxLength={300}
          defaultValue={editing?.emergency_contact ?? ""}
          wide
        />
        <TextField
          label="Notes"
          name="notes"
          maxLength={2000}
          defaultValue={editing?.notes ?? ""}
          wide
        />
      </FormDialog>
    </div>
  );
}
