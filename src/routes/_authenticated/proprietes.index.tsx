import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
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
  ProgressBar,
  Tag,
  Td,
  Th,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { throwIfError } from "@/lib/db-errors";
import { PROPERTY_TYPES, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { PROPERTIES_KEY } from "@/lib/query-keys";
import { useCurrentUser } from "@/lib/session";
import { emptyToNull, formToObject, parseOrThrow, propertySchema } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/proprietes/")({
  head: () => ({ meta: [{ title: "Propriétés" }] }),
  component: PropertiesPage,
});

function PropertiesPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const properties = useQuery({
    queryKey: PROPERTIES_KEY,
    queryFn: async () => {
      const [p, u] = await Promise.all([
        supabase.from("properties").select("*").order("name"),
        supabase.from("units_view").select("id, property_id, is_occupied, status"),
      ]);
      throwIfError(p.error);
      throwIfError(u.error);
      return { properties: p.data ?? [], units: u.data ?? [] };
    },
  });

  const create = useMutation({
    mutationFn: async (form: FormData) => {
      const v = parseOrThrow(propertySchema, formToObject(form));
      const { error } = await supabase.from("properties").insert(emptyToNull(v));
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Propriété ajoutée.");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: PROPERTIES_KEY });
    },
    onError: (e: Error) => toast.error("Ajout impossible", { description: e.message }),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (properties.data?.properties ?? [])
      .filter(
        (p) =>
          !q ||
          `${p.name} ${p.address ?? ""} ${p.city ?? ""} ${p.neighborhood ?? ""}`
            .toLowerCase()
            .includes(q),
      )
      .map((p) => {
        const units = (properties.data?.units ?? []).filter(
          (u) => u.property_id === p.id && u.status !== "inactive",
        );
        return {
          ...p,
          unitCount: units.length,
          occupied: units.filter((u) => u.is_occupied).length,
        };
      });
  }, [properties.data, search]);
  const pager = usePagination(rows, 20);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Propriétés"
        subtitle="Vos immeubles, maisons et terrains, avec leurs logements."
        right={
          <button
            className={BUTTON_CLASS}
            disabled={!canWrite}
            title={canWrite ? undefined : "Espace en lecture seule"}
            onClick={() => setOpen(true)}
          >
            Ajouter une propriété
          </button>
        }
      />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Rechercher (nom, adresse, ville)…"
        className="h-10 w-full max-w-sm rounded-md border border-border bg-card px-3 text-[14px]"
      />
      {properties.isPending ? <LoadingBlock /> : null}
      {properties.error ? <ErrorBlock message={properties.error.message} /> : null}
      {properties.data ? (
        <TableWrap
          footer={
            <>
              <span>{pager.totalItems} propriété(s)</span>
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
              <Th>Type</Th>
              <Th>Adresse</Th>
              <Th>Logements</Th>
              <Th>Statut</Th>
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? (
              <EmptyRow
                colSpan={5}
                label={
                  search ? "Aucun résultat." : "Aucune propriété. Ajoutez votre première propriété."
                }
              />
            ) : (
              pager.pageItems.map((p) => (
                <tr key={p.id} className="border-t border-border">
                  <Td>
                    <Link
                      to="/proprietes/$propertyId"
                      params={{ propertyId: p.id }}
                      className="font-medium text-primary underline-offset-2 hover:underline"
                    >
                      {p.name}
                    </Link>
                  </Td>
                  <Td>{labelOf(PROPERTY_TYPES, p.property_type)}</Td>
                  <Td>{[p.address, p.neighborhood, p.city].filter(Boolean).join(", ") || "—"}</Td>
                  <Td>
                    {p.unitCount === 0 ? (
                      "—"
                    ) : (
                      <div className="w-36">
                        <div className="num mb-1 text-[12px] text-muted-foreground">
                          {p.occupied} occupé(s) / {p.unitCount}
                        </div>
                        <ProgressBar
                          value={p.occupied}
                          max={p.unitCount}
                          label={`Occupation : ${p.occupied} sur ${p.unitCount}`}
                          className="h-1.5"
                        />
                      </div>
                    )}
                  </Td>
                  <Td>
                    {p.status === "archived" ? <Tag>Archivée</Tag> : <Tag tone="ok">Active</Tag>}
                  </Td>
                </tr>
              ))
            )}
          </tbody>
        </TableWrap>
      ) : null}

      <FormDialog
        open={open}
        onOpenChange={setOpen}
        title="Nouvelle propriété"
        onSubmit={(f) => create.mutate(f)}
        busy={create.isPending}
      >
        <TextField label="Nom *" name="name" required maxLength={200} wide />
        <SelectField
          label="Type *"
          name="property_type"
          options={PROPERTY_TYPES}
          defaultValue="building"
        />
        <TextField label="Ville" name="city" maxLength={200} />
        <TextField label="Quartier" name="neighborhood" maxLength={200} />
        <TextField label="Adresse" name="address" maxLength={300} />
        <TextField label="Description" name="description" maxLength={2000} wide />
      </FormDialog>
    </div>
  );
}
