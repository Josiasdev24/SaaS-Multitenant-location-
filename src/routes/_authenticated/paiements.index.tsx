import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  EmptyRow,
  ErrorBlock,
  INPUT_CLASS,
  LoadingBlock,
  PageHeader,
  Pagination,
  TableWrap,
  Tag,
  Td,
  Th,
} from "@/components/kit";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money } from "@/lib/format";
import { RENT_METHODS, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { FINANCE_KEYS, RENT_PAYMENTS_KEY } from "@/lib/query-keys";
import { useRefData } from "@/lib/ref-data";
import { useCurrentUser } from "@/lib/session";
import { cancelReasonSchema, parseOrThrow } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/paiements/")({
  head: () => ({ meta: [{ title: "Paiements" }] }),
  component: PaymentsPage,
});

function PaymentsPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const ref = useRefData();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");

  const payments = useQuery({
    queryKey: RENT_PAYMENTS_KEY,
    queryFn: async () => {
      const [p, r] = await Promise.all([
        supabase
          .from("rent_payments")
          .select("*")
          .order("payment_date", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(1000),
        supabase.from("receipts").select("id, rent_payment_id, receipt_number").limit(1000),
      ]);
      throwIfError(p.error);
      throwIfError(r.error);
      const receipts = new Map((r.data ?? []).map((x) => [x.rent_payment_id, x.receipt_number]));
      return (p.data ?? []).map((x) => ({ ...x, receipt_number: receipts.get(x.id) ?? null }));
    },
  });

  const cancel = useMutation({
    mutationFn: async (input: { id: string; reason: string }) => {
      const v = parseOrThrow(cancelReasonSchema, { reason: input.reason });
      const { error } = await supabase.rpc("cancel_rent_payment", {
        p_payment: input.id,
        p_reason: v.reason,
      });
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Paiement annulé. Il reste visible dans l'historique.");
      FINANCE_KEYS.forEach((k) => queryClient.invalidateQueries({ queryKey: k }));
    },
    onError: (e: Error) => toast.error("Annulation impossible", { description: e.message }),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (payments.data ?? []).filter((p) => {
      if (status && p.status !== status) return false;
      if (!q) return true;
      return `${ref.tenantName(p.tenant_id)} ${p.receipt_number ?? ""} ${p.transaction_reference ?? ""}`
        .toLowerCase()
        .includes(q);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payments.data, search, status, ref.data]);
  const pager = usePagination(rows, 25);

  function askCancel(id: string, label: string) {
    const reason = window.prompt(
      `Annuler le paiement ${label} ?\nMotif de l'annulation (obligatoire) :`,
    );
    if (reason === null) return;
    cancel.mutate({ id, reason });
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Paiements"
        subtitle="Historique des loyers encaissés et reçus. Un paiement ne se modifie pas : il s'annule avec un motif."
      />
      <div className="flex flex-wrap gap-3">
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher (locataire, n° de reçu, référence)…"
          className="h-10 w-full max-w-sm rounded-md border border-border bg-card px-3 text-[14px]"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          aria-label="Statut"
          className={`${INPUT_CLASS} !mt-0 w-auto`}
        >
          <option value="">Tous</option>
          <option value="valid">Valides</option>
          <option value="cancelled">Annulés</option>
        </select>
      </div>
      {payments.isPending ? <LoadingBlock /> : null}
      {payments.error ? <ErrorBlock message={payments.error.message} /> : null}
      {payments.data ? (
        <TableWrap
          minWidth={860}
          footer={
            <>
              <span>{pager.totalItems} paiement(s)</span>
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
              <Th>Locataire</Th>
              <Th>Montant</Th>
              <Th>Mode</Th>
              <Th>Reçu</Th>
              <Th>Statut</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? <EmptyRow colSpan={7} label="Aucun paiement." /> : null}
            {pager.pageItems.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <Td>{dateFr(p.payment_date)}</Td>
                <Td className="font-medium">{ref.tenantName(p.tenant_id)}</Td>
                <Td>{money(p.amount)}</Td>
                <Td>
                  {labelOf(RENT_METHODS, p.payment_method)}
                  {p.transaction_reference ? (
                    <span className="text-faint"> · {p.transaction_reference}</span>
                  ) : null}
                </Td>
                <Td>
                  <Link
                    to="/recu/$paymentId"
                    params={{ paymentId: p.id }}
                    className="text-primary underline"
                  >
                    {p.receipt_number ? `N° ${p.receipt_number}` : "Voir"}
                  </Link>
                </Td>
                <Td>
                  {p.status === "cancelled" ? (
                    <span title={p.cancel_reason ?? undefined}>
                      <Tag tone="late">Annulé</Tag>
                    </span>
                  ) : (
                    <Tag tone="ok">Valide</Tag>
                  )}
                </Td>
                <Td className="text-right">
                  {p.status === "valid" ? (
                    <button
                      className="text-[12px] text-late underline disabled:opacity-40"
                      disabled={!canWrite}
                      title={canWrite ? undefined : "Espace en lecture seule"}
                      onClick={() =>
                        askCancel(p.id, `de ${money(p.amount)} (${ref.tenantName(p.tenant_id)})`)
                      }
                    >
                      Annuler
                    </button>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">{p.cancel_reason}</span>
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : null}
    </div>
  );
}
