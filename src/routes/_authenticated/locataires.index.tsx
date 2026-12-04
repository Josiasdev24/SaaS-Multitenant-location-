import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  EmptyRow,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  TableWrap,
  Td,
  Th,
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
      const row = emptyToNull(v) as typeof v;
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
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Rechercher (nom, téléphone, e-mail)…"
        className="h-10 w-full max-w-sm rounded-md border border-border bg-card px-3 text-[14px]"
      />
      {tenants.isPending ? <LoadingBlock /> : null}
      {tenants.error ? <ErrorBlock message={tenants.error.message} /> : null}
      {tenants.data ? (
        <TableWrap
          footer={
            <>
              <span>{pager.totalItems} locataire(s)</span>
              <Pagination
                page={pager.page}
                totalPages={pager.totalPages}
                onPageChange={pager.setPage}
              />
            </>
          }
        >
          <thead>
            <tr>
              <Th>Nom</Th>
              <Th>Téléphone</Th>
              <Th>E-mail</Th>
              <Th>Pièce d'identité</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? (
              <EmptyRow
                colSpan={5}
                label={
                  search ? "Aucun résultat." : "Aucun locataire. Ajoutez votre premier locataire."
                }
              />
            ) : null}
            {pager.pageItems.map((t) => (
              <tr key={t.id} className="border-t border-border">
                <Td className="font-medium">{t.full_name}</Td>
                <Td>{t.phone ?? "—"}</Td>
                <Td>{t.email ?? "—"}</Td>
                <Td>
                  {t.identification_number
                    ? `${labelOf(ID_TYPES, t.identification_type)} ${t.identification_number}`
                    : "—"}
                </Td>
                <Td className="text-right">
                  <button
                    className="mr-3 text-[12px] underline disabled:opacity-40"
                    {...ro}
                    onClick={() => setDialog({ id: t.id })}
                  >
                    Modifier
                  </button>
                  <button
                    className="text-[12px] text-late underline disabled:opacity-40"
                    {...ro}
                    onClick={() =>
                      window.confirm(`Supprimer « ${t.full_name} » ?`) && remove.mutate(t.id)
                    }
                  >
                    Supprimer
                  </button>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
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
