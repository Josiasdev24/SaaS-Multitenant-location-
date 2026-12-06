import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Receipt } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  EmptyRow,
  EmptyState,
  ErrorBlock,
  INPUT_CLASS,
  Kpi,
  KpiGrid,
  LoadingBlock,
  PageHeader,
  Pagination,
  TableWrap,
  Tag,
  Td,
  Th,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money, todayISO } from "@/lib/format";
import { INVOICE_STATUSES, RENT_METHODS, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { FINANCE_KEYS, INVOICES_KEY } from "@/lib/query-keys";
import { useRefData } from "@/lib/ref-data";
import { useCurrentUser } from "@/lib/session";
import { formToObject, parseOrThrow, rentPaymentSchema } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/loyers/")({
  head: () => ({ meta: [{ title: "Loyers" }] }),
  component: RentPage,
});

type Invoice = {
  id: string;
  lease_id: string;
  tenant_id: string;
  unit_id: string;
  billing_period: string;
  due_date: string;
  amount_due: number;
  amount_paid: number;
  status: string;
};

function nextMonthStart(month: string): string {
  const [y, m] = month.split("-").map(Number);
  const d = new Date(Date.UTC(y ?? 1970, m ?? 1, 1));
  return d.toISOString().slice(0, 10);
}

function RentPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const ref = useRefData();
  const [month, setMonth] = useState(todayISO().slice(0, 7));
  const [mode, setMode] = useState<"month" | "overdue">("month");
  const [statusFilter, setStatusFilter] = useState("");
  const [paying, setPaying] = useState<Invoice | null>(null);

  const refresh = () => FINANCE_KEYS.forEach((k) => queryClient.invalidateQueries({ queryKey: k }));

  const invoices = useQuery({
    queryKey: [...INVOICES_KEY, mode, month],
    queryFn: async () => {
      let q = supabase
        .from("rent_invoices")
        .select(
          "id, lease_id, tenant_id, unit_id, billing_period, due_date, amount_due, amount_paid, status",
        )
        .order("due_date", { ascending: mode === "month" })
        .limit(1000);
      if (mode === "month") {
        q = q.gte("billing_period", `${month}-01`).lt("billing_period", nextMonthStart(month));
      } else {
        q = q.in("status", ["unpaid", "partial"]).lt("due_date", todayISO());
      }
      const { data, error } = await q;
      throwIfError(error);
      return (data ?? []) as Invoice[];
    },
  });

  const generate = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("generate_due_invoices", {
        p_month: `${month}-01`,
      });
      throwIfError(error);
      return data ?? 0;
    },
    onSuccess: (n) => {
      toast.success(
        n === 0 ? "Aucune nouvelle facture : tout est déjà généré." : `${n} facture(s) générée(s).`,
      );
      refresh();
    },
    onError: (e: Error) => toast.error("Génération impossible", { description: e.message }),
  });

  const pay = useMutation({
    mutationFn: async (input: { invoice: Invoice; form: FormData }) => {
      const v = parseOrThrow(rentPaymentSchema, formToObject(input.form));
      const balance = input.invoice.amount_due - input.invoice.amount_paid;
      if (v.amount > balance)
        throw new Error(`Le montant dépasse le solde restant (${money(balance)}).`);
      const { error } = await supabase.from("rent_payments").insert({
        rent_invoice_id: input.invoice.id,
        amount: v.amount,
        payment_date: v.payment_date,
        payment_method: v.payment_method,
        transaction_reference: v.transaction_reference ? v.transaction_reference : null,
        notes: v.notes ? v.notes : null,
      });
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Paiement enregistré. Le reçu est disponible dans « Paiements ».");
      setPaying(null);
      refresh();
    },
    onError: (e: Error) => toast.error("Paiement impossible", { description: e.message }),
  });

  const cancelInvoice = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("rent_invoices")
        .update({ status: "cancelled" })
        .eq("id", id);
      throwIfError(error);
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error("Annulation impossible", { description: e.message }),
  });

  const restoreInvoice = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase
        .from("rent_invoices")
        .update({ status: "unpaid" })
        .eq("id", id);
      throwIfError(error);
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error("Rétablissement impossible", { description: e.message }),
  });

  const today = todayISO();
  const isOverdue = (i: Invoice) =>
    (i.status === "unpaid" || i.status === "partial") && i.due_date < today;

  const rows = useMemo(() => {
    const all = invoices.data ?? [];
    if (!statusFilter) return all;
    if (statusFilter === "overdue") return all.filter(isOverdue);
    return all.filter((i) => i.status === statusFilter);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoices.data, statusFilter, today]);
  const pager = usePagination(rows, 25);

  const totals = useMemo(() => {
    const live = (invoices.data ?? []).filter((i) => i.status !== "cancelled");
    return {
      due: live.reduce((s, i) => s + i.amount_due, 0),
      paid: live.reduce((s, i) => s + i.amount_paid, 0),
    };
  }, [invoices.data]);

  const ro = { disabled: !canWrite, title: canWrite ? undefined : "Espace en lecture seule" };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Loyers"
        subtitle="Factures de loyer, encaissements et impayés."
        right={
          <button
            className={BUTTON_CLASS}
            disabled={!canWrite || generate.isPending || mode !== "month"}
            title={
              canWrite
                ? "Crée les factures manquantes du mois affiché pour les baux en cours"
                : "Espace en lecture seule"
            }
            onClick={() => generate.mutate()}
          >
            {generate.isPending ? "Génération…" : "Générer les factures du mois"}
          </button>
        }
      />

      <div className="flex flex-wrap items-end gap-3">
        <div>
          <label htmlFor="mode" className="label-caps">
            Afficher
          </label>
          <select
            id="mode"
            value={mode}
            onChange={(e) => setMode(e.target.value as "month" | "overdue")}
            className={INPUT_CLASS}
          >
            <option value="month">Un mois</option>
            <option value="overdue">Tous les impayés en retard</option>
          </select>
        </div>
        {mode === "month" ? (
          <div>
            <label htmlFor="month" className="label-caps">
              Mois
            </label>
            <input
              id="month"
              type="month"
              value={month}
              onChange={(e) => e.target.value && setMonth(e.target.value)}
              className={INPUT_CLASS}
            />
          </div>
        ) : null}
        <div>
          <label htmlFor="status" className="label-caps">
            Statut
          </label>
          <select
            id="status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className={INPUT_CLASS}
          >
            <option value="">Tous</option>
            {INVOICE_STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
            <option value="overdue">En retard</option>
          </select>
        </div>
      </div>

      {invoices.data ? (
        <KpiGrid>
          <Kpi label="Facturé" value={money(totals.due)} />
          <Kpi label="Encaissé" value={money(totals.paid)} />
          <Kpi label="Reste à encaisser" value={money(totals.due - totals.paid)} />
        </KpiGrid>
      ) : null}

      {invoices.isPending ? <LoadingBlock /> : null}
      {invoices.error ? <ErrorBlock message={invoices.error.message} /> : null}
      {invoices.data ? (
        <>
        <ul className="space-y-3 md:hidden">
          {pager.pageItems.length === 0 ? (
            <li>
              <EmptyState
                icon={Receipt}
                title={mode === "month" ? "Aucune facture pour ce mois" : "Aucun impayé en retard"}
                description={
                  mode === "month"
                    ? "Utilisez « Générer les factures du mois » pour créer les loyers de vos baux en cours."
                    : "Tous vos loyers échus sont réglés."
                }
              />
            </li>
          ) : null}
          {pager.pageItems.map((i) => {
            const balance = i.amount_due - i.amount_paid;
            const overdue = isOverdue(i);
            return (
              <li key={i.id} className="rounded-xl border border-border bg-card p-4 shadow-card">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[15px] font-bold">{ref.tenantName(i.tenant_id)}</div>
                    <div className="truncate text-[13px] text-muted-foreground">
                      {ref.unitLabel(i.unit_id)} · échéance le {dateFr(i.due_date)}
                    </div>
                  </div>
                  <Tag
                    tone={
                      i.status === "paid"
                        ? "ok"
                        : overdue
                          ? "late"
                          : i.status === "partial"
                            ? "partial"
                            : "neutral"
                    }
                  >
                    {overdue ? "En retard" : labelOf(INVOICE_STATUSES, i.status)}
                  </Tag>
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2 text-[12px]">
                  <div>
                    <div className="text-muted-foreground">Montant</div>
                    <div className="num text-[14px] font-semibold">{money(i.amount_due)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Payé</div>
                    <div className="num text-[14px] font-semibold text-ok">{money(i.amount_paid)}</div>
                  </div>
                  <div>
                    <div className="text-muted-foreground">Solde</div>
                    <div className="num text-[14px] font-semibold">{money(balance)}</div>
                  </div>
                </div>
                {(balance > 0 && i.status !== "cancelled") ||
                (i.status === "unpaid" && i.amount_paid === 0) ? (
                  <div className="mt-3 flex items-center justify-between gap-3 border-t border-border pt-3">
                    {balance > 0 && i.status !== "cancelled" ? (
                      <button className={`${BUTTON_CLASS} h-9`} {...ro} onClick={() => setPaying(i)}>
                        Encaisser
                      </button>
                    ) : (
                      <span />
                    )}
                    {i.status === "unpaid" && i.amount_paid === 0 ? (
                      <button
                        className="text-[13px] font-medium text-late hover:underline disabled:opacity-40"
                        {...ro}
                        onClick={() =>
                          window.confirm("Annuler cette facture ?") && cancelInvoice.mutate(i.id)
                        }
                      >
                        Annuler
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
        <div className="md:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
            <span>{pager.totalItems} facture(s)</span>
            <Pagination
              page={pager.page}
              totalPages={pager.totalPages}
              onPageChange={pager.setPage}
            />
          </div>
        </div>
          <div className="hidden md:block">
        <TableWrap
          minWidth={860}
          footer={
            <>
              <span>{pager.totalItems} facture(s)</span>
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
              <Th>Locataire</Th>
              <Th>Logement</Th>
              <Th>Échéance</Th>
              <Th>Montant</Th>
              <Th>Payé</Th>
              <Th>Solde</Th>
              <Th>Statut</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? (
              <EmptyRow
                colSpan={8}
                label={
                  mode === "month"
                    ? "Aucune facture pour ce mois. Utilisez « Générer les factures du mois »."
                    : "Aucun impayé en retard."
                }
              />
            ) : null}
            {pager.pageItems.map((i) => {
              const balance = i.amount_due - i.amount_paid;
              const overdue = isOverdue(i);
              return (
                <tr key={i.id} className="border-t border-border">
                  <Td className="font-medium">{ref.tenantName(i.tenant_id)}</Td>
                  <Td>{ref.unitLabel(i.unit_id)}</Td>
                  <Td>{dateFr(i.due_date)}</Td>
                  <Td>{money(i.amount_due)}</Td>
                  <Td>{money(i.amount_paid)}</Td>
                  <Td>{money(balance)}</Td>
                  <Td>
                    <Tag
                      tone={
                        i.status === "paid"
                          ? "ok"
                          : overdue
                            ? "late"
                            : i.status === "partial"
                              ? "partial"
                              : "neutral"
                      }
                    >
                      {overdue ? "En retard" : labelOf(INVOICE_STATUSES, i.status)}
                    </Tag>
                  </Td>
                  <Td className="whitespace-nowrap text-right">
                    {balance > 0 && i.status !== "cancelled" ? (
                      <button
                        className="mr-3 text-[12px] underline disabled:opacity-40"
                        {...ro}
                        onClick={() => setPaying(i)}
                      >
                        Encaisser
                      </button>
                    ) : null}
                    {i.status === "unpaid" && i.amount_paid === 0 ? (
                      <button
                        className="text-[12px] text-late underline disabled:opacity-40"
                        {...ro}
                        onClick={() =>
                          window.confirm("Annuler cette facture ?") && cancelInvoice.mutate(i.id)
                        }
                      >
                        Annuler
                      </button>
                    ) : null}
                    {i.status === "cancelled" ? (
                      <button
                        className="text-[12px] underline disabled:opacity-40"
                        {...ro}
                        onClick={() => restoreInvoice.mutate(i.id)}
                      >
                        Rétablir
                      </button>
                    ) : null}
                  </Td>
                </tr>
              );
            })}
          </tbody>
        </TableWrap>
          </div>
        </>
      ) : null}

      <FormDialog
        key={`pay-${paying?.id ?? "none"}`}
        open={paying !== null}
        onOpenChange={(o) => !o && setPaying(null)}
        title={paying ? `Encaisser — ${ref.tenantName(paying.tenant_id)}` : "Encaisser"}
        onSubmit={(form) => paying && pay.mutate({ invoice: paying, form })}
        busy={pay.isPending}
        submitLabel="Enregistrer le paiement"
      >
        {paying ? (
          <p className="text-[13px] md:col-span-2">
            Facture du {dateFr(paying.due_date)} · reste à payer{" "}
            <strong>{money(paying.amount_due - paying.amount_paid)}</strong>. Un paiement enregistré
            ne peut plus être modifié : en cas d'erreur, on l'annule avec un motif.
          </p>
        ) : null}
        <TextField
          label="Montant (FCFA) *"
          name="amount"
          type="number"
          required
          min={1}
          step="1"
          max={paying ? paying.amount_due - paying.amount_paid : undefined}
          defaultValue={paying ? paying.amount_due - paying.amount_paid : 0}
        />
        <TextField
          label="Date *"
          name="payment_date"
          type="date"
          required
          max={todayISO()}
          defaultValue={todayISO()}
        />
        <SelectField
          label="Mode de paiement *"
          name="payment_method"
          options={RENT_METHODS}
          defaultValue="cash"
        />
        <TextField
          label="Référence (Mobile Money, virement…)"
          name="transaction_reference"
          maxLength={200}
        />
        <TextField label="Notes" name="notes" maxLength={1000} wide />
      </FormDialog>
    </div>
  );
}
