import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  EmptyRow,
  ErrorBlock,
  Kpi,
  KpiGrid,
  LoadingBlock,
  PageHeader,
  Pagination,
  TableWrap,
  Td,
  Th,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { PropertyUnitFields } from "@/components/property-unit-fields";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money, todayISO } from "@/lib/format";
import { EXPENSE_CATEGORIES, RENT_METHODS } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { DASHBOARD_KEY, EXPENSES_KEY } from "@/lib/query-keys";
import { useRefData } from "@/lib/ref-data";
import { useCurrentUser } from "@/lib/session";
import { expenseSchema, formToObject, parseOrThrow } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/depenses/")({
  head: () => ({ meta: [{ title: "Dépenses" }] }),
  component: ExpensesPage,
});

function ExpensesPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const ref = useRefData();
  const [dialog, setDialog] = useState<{ id: string | null } | null>(null);
  const [month, setMonth] = useState(todayISO().slice(0, 7));

  const expenses = useQuery({
    queryKey: EXPENSES_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("expenses")
        .select("*")
        .order("expense_date", { ascending: false })
        .limit(2000);
      throwIfError(error);
      return data ?? [];
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: EXPENSES_KEY });
    queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY });
  };

  const save = useMutation({
    mutationFn: async (input: { id: string | null; form: FormData }) => {
      const v = parseOrThrow(expenseSchema, formToObject(input.form));
      const row = {
        category: v.category,
        amount: v.amount,
        expense_date: v.expense_date,
        payment_method: v.payment_method ? v.payment_method : null,
        property_id: v.property_id ? v.property_id : null,
        unit_id: v.property_id && v.unit_id ? v.unit_id : null,
        description: v.description ? v.description : null,
      };
      const { error } = input.id
        ? await supabase.from("expenses").update(row).eq("id", input.id)
        : await supabase.from("expenses").insert(row);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Dépense enregistrée.");
      setDialog(null);
      refresh();
    },
    onError: (e: Error) => toast.error("Enregistrement impossible", { description: e.message }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("expenses").delete().eq("id", id);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Dépense supprimée (l'opération est journalisée).");
      refresh();
    },
    onError: (e: Error) => toast.error("Suppression impossible", { description: e.message }),
  });

  const rows = useMemo(
    () => (expenses.data ?? []).filter((x) => x.expense_date.startsWith(month)),
    [expenses.data, month],
  );
  const total = rows.reduce((s, x) => s + x.amount, 0);
  const pager = usePagination(rows, 25);
  const editing = dialog?.id ? (expenses.data ?? []).find((x) => x.id === dialog.id) : undefined;
  const ro = { disabled: !canWrite, title: canWrite ? undefined : "Espace en lecture seule" };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Dépenses"
        subtitle="Réparations, taxes, assurance… ce que vous payez pour vos biens."
        right={
          <button className={BUTTON_CLASS} {...ro} onClick={() => setDialog({ id: null })}>
            Ajouter une dépense
          </button>
        }
      />
      <div>
        <label htmlFor="exp-month" className="label-caps mr-3">
          Mois
        </label>
        <input
          id="exp-month"
          type="month"
          value={month}
          onChange={(e) => e.target.value && setMonth(e.target.value)}
          className="h-9 rounded-md border border-border bg-card px-2 text-[13px]"
        />
      </div>
      <KpiGrid>
        <Kpi label="Total du mois" value={money(total)} hint={`${rows.length} dépense(s)`} />
      </KpiGrid>
      {expenses.isPending ? <LoadingBlock /> : null}
      {expenses.error ? <ErrorBlock message={expenses.error.message} /> : null}
      {expenses.data ? (
        <TableWrap
          minWidth={780}
          footer={
            <>
              <span>{pager.totalItems} dépense(s)</span>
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
              <Th>Date</Th>
              <Th>Catégorie</Th>
              <Th>Concerne</Th>
              <Th>Montant</Th>
              <Th>Description</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? (
              <EmptyRow colSpan={6} label="Aucune dépense ce mois-ci." />
            ) : null}
            {pager.pageItems.map((x) => (
              <tr key={x.id} className="border-t border-border">
                <Td>{dateFr(x.expense_date)}</Td>
                <Td className="font-medium">{x.category}</Td>
                <Td>
                  {x.unit_id
                    ? ref.unitLabel(x.unit_id)
                    : x.property_id
                      ? ref.propertyName(x.property_id)
                      : "Général"}
                </Td>
                <Td>{money(x.amount)}</Td>
                <Td>{x.description ?? "—"}</Td>
                <Td className="whitespace-nowrap text-right">
                  <button
                    className="mr-3 text-[12px] underline disabled:opacity-40"
                    {...ro}
                    onClick={() => setDialog({ id: x.id })}
                  >
                    Modifier
                  </button>
                  <button
                    className="text-[12px] text-late underline disabled:opacity-40"
                    {...ro}
                    onClick={() =>
                      window.confirm(`Supprimer cette dépense de ${money(x.amount)} ?`) &&
                      remove.mutate(x.id)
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
        key={`e-${dialog?.id ?? "new"}-${dialog !== null}`}
        open={dialog !== null}
        onOpenChange={(o) => !o && setDialog(null)}
        title={editing ? "Modifier la dépense" : "Nouvelle dépense"}
        onSubmit={(form) => dialog && save.mutate({ id: dialog.id, form })}
        busy={save.isPending}
      >
        <div>
          <label htmlFor="category" className="label-caps">
            Catégorie *
          </label>
          <input
            id="category"
            name="category"
            required
            maxLength={100}
            list="expense-categories"
            defaultValue={editing?.category ?? ""}
            className="mt-1.5 h-10 w-full rounded-md border border-border bg-card px-3 text-[14px]"
          />
          <datalist id="expense-categories">
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
        </div>
        <TextField
          label="Montant (FCFA) *"
          name="amount"
          type="number"
          required
          min={1}
          step="1"
          defaultValue={editing?.amount ?? ""}
        />
        <TextField
          label="Date *"
          name="expense_date"
          type="date"
          required
          defaultValue={editing?.expense_date ?? todayISO()}
        />
        <SelectField
          label="Mode de paiement"
          name="payment_method"
          options={RENT_METHODS}
          placeholder="—"
          defaultValue={editing?.payment_method ?? ""}
        />
        <PropertyUnitFields propertyId={editing?.property_id} unitId={editing?.unit_id} />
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
