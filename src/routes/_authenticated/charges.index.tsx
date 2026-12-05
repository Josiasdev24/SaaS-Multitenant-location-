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
  Tag,
  Td,
  Th,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { PropertyUnitFields } from "@/components/property-unit-fields";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money } from "@/lib/format";
import { CHARGE_CATEGORIES, CHARGE_FREQUENCIES, CHARGE_STATUSES, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { CHARGES_KEY } from "@/lib/query-keys";
import { useRefData } from "@/lib/ref-data";
import { useCurrentUser } from "@/lib/session";
import { chargeSchema, formToObject, parseOrThrow } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/charges/")({
  head: () => ({ meta: [{ title: "Charges" }] }),
  component: ChargesPage,
});

function ChargesPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const ref = useRefData();
  const [dialog, setDialog] = useState<{ id: string | null } | null>(null);
  const [status, setStatus] = useState("pending");

  const charges = useQuery({
    queryKey: CHARGES_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("charges")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000);
      throwIfError(error);
      return data ?? [];
    },
  });

  const save = useMutation({
    mutationFn: async (input: { id: string | null; form: FormData }) => {
      const v = parseOrThrow(chargeSchema, formToObject(input.form));
      const row = {
        name: v.name,
        category: v.category,
        amount: v.amount,
        frequency: v.frequency,
        status: v.status,
        property_id: v.property_id ? v.property_id : null,
        unit_id: v.property_id && v.unit_id ? v.unit_id : null,
        due_date: v.due_date ? v.due_date : null,
        description: v.description ? v.description : null,
      };
      const { error } = input.id
        ? await supabase.from("charges").update(row).eq("id", input.id)
        : await supabase.from("charges").insert(row);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Charge enregistrée.");
      setDialog(null);
      queryClient.invalidateQueries({ queryKey: CHARGES_KEY });
    },
    onError: (e: Error) => toast.error("Enregistrement impossible", { description: e.message }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("charges").delete().eq("id", id);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Charge supprimée.");
      queryClient.invalidateQueries({ queryKey: CHARGES_KEY });
    },
    onError: (e: Error) => toast.error("Suppression impossible", { description: e.message }),
  });

  const rows = useMemo(
    () => (charges.data ?? []).filter((c) => !status || c.status === status),
    [charges.data, status],
  );
  const pager = usePagination(rows, 25);
  const editing = dialog?.id ? (charges.data ?? []).find((c) => c.id === dialog.id) : undefined;
  const ro = { disabled: !canWrite, title: canWrite ? undefined : "Espace en lecture seule" };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Charges"
        subtitle="Eau, électricité, internet, ordures, entretien… liées à une propriété ou à un logement."
        right={
          <button className={BUTTON_CLASS} {...ro} onClick={() => setDialog({ id: null })}>
            Ajouter une charge
          </button>
        }
      />
      <div>
        <label htmlFor="charge-status" className="label-caps mr-3">
          Statut
        </label>
        <select
          id="charge-status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-9 rounded-md border border-border bg-card px-2 text-[13px]"
        >
          <option value="">Toutes</option>
          {CHARGE_STATUSES.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </select>
      </div>
      {charges.isPending ? <LoadingBlock /> : null}
      {charges.error ? <ErrorBlock message={charges.error.message} /> : null}
      {charges.data ? (
        <TableWrap
          minWidth={860}
          footer={
            <>
              <span>{pager.totalItems} charge(s)</span>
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
              <Th>Libellé</Th>
              <Th>Catégorie</Th>
              <Th>Concerne</Th>
              <Th>Montant</Th>
              <Th>Fréquence</Th>
              <Th>Échéance</Th>
              <Th>Statut</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? <EmptyRow colSpan={8} label="Aucune charge." /> : null}
            {pager.pageItems.map((c) => (
              <tr key={c.id} className="border-t border-border">
                <Td className="font-medium">{c.name}</Td>
                <Td>{labelOf(CHARGE_CATEGORIES, c.category)}</Td>
                <Td>
                  {c.unit_id
                    ? ref.unitLabel(c.unit_id)
                    : c.property_id
                      ? ref.propertyName(c.property_id)
                      : "Général"}
                </Td>
                <Td>{money(c.amount)}</Td>
                <Td>{labelOf(CHARGE_FREQUENCIES, c.frequency)}</Td>
                <Td>{c.due_date ? dateFr(c.due_date) : "—"}</Td>
                <Td>
                  <Tag
                    tone={
                      c.status === "paid" ? "ok" : c.status === "cancelled" ? "neutral" : "partial"
                    }
                  >
                    {labelOf(CHARGE_STATUSES, c.status)}
                  </Tag>
                </Td>
                <Td className="whitespace-nowrap text-right">
                  <button
                    className="mr-3 text-[12px] underline disabled:opacity-40"
                    {...ro}
                    onClick={() => setDialog({ id: c.id })}
                  >
                    Modifier
                  </button>
                  <button
                    className="text-[12px] text-late underline disabled:opacity-40"
                    {...ro}
                    onClick={() =>
                      window.confirm(`Supprimer la charge « ${c.name} » ?`) && remove.mutate(c.id)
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
        key={`c-${dialog?.id ?? "new"}-${dialog !== null}`}
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={editing ? "Modifier la charge" : "Nouvelle charge"}
        onSubmit={(form) => dialog && save.mutate({ id: dialog.id, form })}
        busy={save.isPending}
      >
        <TextField
          label="Libellé *"
          name="name"
          required
          maxLength={200}
          defaultValue={editing?.name ?? ""}
          wide
        />
        <SelectField
          label="Catégorie *"
          name="category"
          options={CHARGE_CATEGORIES}
          defaultValue={editing?.category ?? "other"}
        />
        <TextField
          label="Montant (FCFA) *"
          name="amount"
          type="number"
          required
          min={0}
          step="1"
          defaultValue={editing?.amount ?? 0}
        />
        <SelectField
          label="Fréquence *"
          name="frequency"
          options={CHARGE_FREQUENCIES}
          defaultValue={editing?.frequency ?? "monthly"}
        />
        <SelectField
          label="Statut *"
          name="status"
          options={CHARGE_STATUSES}
          defaultValue={editing?.status ?? "pending"}
        />
        <PropertyUnitFields propertyId={editing?.property_id} unitId={editing?.unit_id} />
        <TextField
          label="Échéance"
          name="due_date"
          type="date"
          defaultValue={editing?.due_date ?? ""}
        />
        <TextField
          label="Description"
          name="description"
          maxLength={2000}
          defaultValue={editing?.description ?? ""}
          wide
        />
      </FormDialog>
    </div>
  );
}
