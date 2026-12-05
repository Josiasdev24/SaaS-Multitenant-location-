import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { BUTTON_CLASS, ErrorBlock, LoadingBlock } from "@/components/kit";
import { PrintHeader } from "@/components/print-header";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money } from "@/lib/format";
import { RENT_METHODS, labelOf } from "@/lib/labels";
import { useRefData } from "@/lib/ref-data";

export const Route = createFileRoute("/_authenticated/recu/$paymentId")({
  head: () => ({ meta: [{ title: "Reçu de loyer" }] }),
  component: ReceiptPage,
});

function periodLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return new Intl.DateTimeFormat("fr-FR", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(d);
}

function ReceiptPage() {
  const { paymentId } = Route.useParams();
  const ref = useRefData();

  const data = useQuery({
    queryKey: ["receipt", paymentId],
    queryFn: async () => {
      const pay = await supabase
        .from("rent_payments")
        .select("*")
        .eq("id", paymentId)
        .maybeSingle();
      throwIfError(pay.error);
      if (!pay.data) return null;
      const [rec, inv] = await Promise.all([
        supabase.from("receipts").select("*").eq("rent_payment_id", paymentId).maybeSingle(),
        supabase.from("rent_invoices").select("*").eq("id", pay.data.rent_invoice_id).maybeSingle(),
      ]);
      throwIfError(rec.error);
      throwIfError(inv.error);
      return { payment: pay.data, receipt: rec.data, invoice: inv.data };
    },
  });

  if (data.isPending || ref.isPending) return <LoadingBlock />;
  if (data.error) return <ErrorBlock message={data.error.message} />;
  if (ref.error) return <ErrorBlock message={ref.error.message} />;
  if (!data.data) {
    return (
      <div className="space-y-3">
        <p className="text-[14px]">Reçu introuvable.</p>
        <Link to="/paiements" className="text-primary underline">
          Retour aux paiements
        </Link>
      </div>
    );
  }
  const { payment, receipt, invoice } = data.data;
  const cancelled = payment.status === "cancelled";
  const remaining = invoice ? invoice.amount_due - invoice.amount_paid : null;

  return (
    <>
      <div className="flex items-center justify-between print:hidden">
        <Link to="/paiements" className="text-[13px] text-primary underline">
          ← Paiements
        </Link>
        <button className={BUTTON_CLASS} onClick={() => window.print()}>
          Imprimer le reçu
        </button>
      </div>

      <div
        id="print-area"
        className="mx-auto max-w-[720px] rounded-lg border border-border bg-card p-8 text-print-ink print:border-0 print:p-0"
      >
        <PrintHeader />
        <div className="flex items-start justify-between gap-4">
          <h2 className="font-serif text-[26px] uppercase tracking-wide">Reçu de loyer</h2>
          <div className="text-right text-[13px]">
            <div className="font-semibold">N° {receipt?.receipt_number ?? "—"}</div>
            <div>Date du paiement : {dateFr(payment.payment_date)}</div>
          </div>
        </div>

        {cancelled ? (
          <p className="mt-4 rounded border-2 border-black p-2 text-center text-[14px] font-bold uppercase">
            Paiement annulé le {dateFr(payment.cancelled_at)} — ce reçu n'est plus valable
            {payment.cancel_reason ? ` (${payment.cancel_reason})` : ""}
          </p>
        ) : null}

        <dl className="mt-6 grid grid-cols-[160px_1fr] gap-x-4 gap-y-2 text-[14px]">
          <dt className="font-semibold">Reçu de</dt>
          <dd>{ref.tenantName(payment.tenant_id)}</dd>
          <dt className="font-semibold">Logement</dt>
          <dd>{invoice ? ref.unitLabel(invoice.unit_id) : "—"}</dd>
          <dt className="font-semibold">Période</dt>
          <dd className="capitalize">{invoice ? periodLabel(invoice.billing_period) : "—"}</dd>
          <dt className="font-semibold">Montant reçu</dt>
          <dd className="text-[18px] font-bold">{money(payment.amount)}</dd>
          <dt className="font-semibold">Mode de paiement</dt>
          <dd>
            {labelOf(RENT_METHODS, payment.payment_method)}
            {payment.transaction_reference ? ` — réf. ${payment.transaction_reference}` : ""}
          </dd>
          {invoice ? (
            <>
              <dt className="font-semibold">Loyer de la période</dt>
              <dd>{money(invoice.amount_due)}</dd>
              <dt className="font-semibold">Reste à payer (à ce jour)</dt>
              <dd>{remaining === null ? "—" : money(remaining)}</dd>
            </>
          ) : null}
          {payment.notes ? (
            <>
              <dt className="font-semibold">Notes</dt>
              <dd>{payment.notes}</dd>
            </>
          ) : null}
        </dl>

        <div className="mt-14 flex justify-between text-[13px]">
          <div>Le locataire</div>
          <div>Le propriétaire</div>
        </div>
      </div>
    </>
  );
}
