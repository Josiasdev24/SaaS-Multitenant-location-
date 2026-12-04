import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  ErrorBlock,
  INPUT_CLASS,
  LoadingBlock,
  PageHeader,
  Panel,
  Section,
  Tag,
} from "@/components/kit";
import { dateFr, money, todayISO } from "@/lib/format";
import { useCurrentUser } from "@/lib/session";
import {
  PAYMENT_METHODS,
  PAYMENT_STATUS_LABELS,
  STATE_HELP,
  STATE_LABELS,
  paymentInstructions,
} from "@/lib/subscription";
import { parseOrThrow, subscriptionPaymentSchema } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/abonnement/")({
  head: () => ({ meta: [{ title: "Abonnement" }] }),
  component: SubscriptionPage,
});

const PAYMENTS_KEY = ["subscription-payments"] as const;

function stateTone(state: string): "ok" | "partial" | "late" | "neutral" {
  if (state === "active") return "ok";
  if (state === "grace" || state === "pending") return "partial";
  return "late";
}

function SubscriptionPage() {
  const { data: user } = useCurrentUser();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<string>(PAYMENT_METHODS[0]?.value ?? "mobile_money");
  const sub = user?.subscription ?? null;
  const instructions = paymentInstructions();

  const payments = useQuery({
    queryKey: PAYMENTS_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("subscription_payments")
        .select(
          "id, amount, currency, payment_method, transaction_reference, status, paid_at, rejection_reason, created_at",
        )
        .order("created_at", { ascending: false })
        .limit(50);
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const submit = useMutation({
    mutationFn: async (input: {
      method: string;
      reference: string;
      amount: number;
      paidAt: string;
    }) => {
      const { error } = await supabase.rpc("submit_subscription_payment", {
        p_method: input.method,
        p_reference: input.reference,
        p_amount: input.amount,
        p_paid_at: new Date(input.paidAt).toISOString(),
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => {
      toast.success("Paiement déclaré. Il sera vérifié par la plateforme.");
      queryClient.invalidateQueries({ queryKey: PAYMENTS_KEY });
    },
    onError: (err: Error) => toast.error("Déclaration impossible", { description: err.message }),
  });

  if (!user || !sub) return <LoadingBlock />;

  function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const formEl = e.currentTarget;
    const form = new FormData(formEl);
    try {
      const values = parseOrThrow(subscriptionPaymentSchema, {
        method,
        reference: String(form.get("reference") ?? ""),
        amount: String(form.get("amount") ?? ""),
      });
      const paidAt = String(form.get("paid_at") || todayISO());
      submit.mutate({ ...values, paidAt }, { onSuccess: () => formEl.reset() });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Données invalides.");
    }
  }

  const hasPending = (payments.data ?? []).some((p) => p.status === "pending");

  return (
    <div className="space-y-8">
      <PageHeader
        title="Abonnement"
        subtitle={`Formule ${sub.plan_name} · ${money(sub.amount)} par mois`}
      />

      <Panel>
        <div className="flex flex-wrap items-center gap-3">
          <Tag tone={stateTone(sub.state)}>{STATE_LABELS[sub.state]}</Tag>
          {sub.expires_at ? (
            <span className="text-[13px] text-muted-foreground">
              Valable jusqu'au {dateFr(sub.expires_at)}
              {sub.state === "active" && sub.days_left !== null
                ? ` (${sub.days_left} jour${sub.days_left > 1 ? "s" : ""} restant${sub.days_left > 1 ? "s" : ""})`
                : ""}
              {sub.state === "grace" && sub.grace_ends_at
                ? ` · grâce jusqu'au ${dateFr(sub.grace_ends_at)}`
                : ""}
            </span>
          ) : null}
        </div>
        <p className="mt-3 text-[13px]">{STATE_HELP[sub.state]}</p>
      </Panel>

      <Section title="Payer et déclarer un paiement">
        <Panel>
          <p className="text-[13px] text-muted-foreground">
            Payez {money(sub.amount)} par le moyen indiqué, puis déclarez le paiement ci-dessous
            avec sa référence. La plateforme vérifie manuellement et active ou prolonge votre
            abonnement d'un mois.
          </p>
          {instructions ? (
            <p className="mt-3 whitespace-pre-line rounded-md bg-muted px-3 py-2 text-[13px]">
              {instructions}
            </p>
          ) : (
            <p className="mt-3 text-[13px] text-muted-foreground">
              Les consignes de paiement vous seront communiquées par la plateforme.
            </p>
          )}
          {sub.state === "suspended" ? (
            <p className="mt-3 text-[13px] text-late">
              Abonnement suspendu : contactez la plateforme.
            </p>
          ) : (
            <form onSubmit={onSubmit} className="mt-4 grid gap-4 md:grid-cols-2">
              <div>
                <label htmlFor="method" className="label-caps">
                  Moyen de paiement
                </label>
                <select
                  id="method"
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className={INPUT_CLASS}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label htmlFor="reference" className="label-caps">
                  Référence de la transaction *
                </label>
                <input
                  id="reference"
                  name="reference"
                  required
                  maxLength={200}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="amount" className="label-caps">
                  Montant ({sub.currency})
                </label>
                <input
                  id="amount"
                  name="amount"
                  type="number"
                  required
                  min={1}
                  step="1"
                  defaultValue={sub.amount}
                  className={INPUT_CLASS}
                />
              </div>
              <div>
                <label htmlFor="paid_at" className="label-caps">
                  Date du paiement
                </label>
                <input
                  id="paid_at"
                  name="paid_at"
                  type="date"
                  required
                  defaultValue={todayISO()}
                  max={todayISO()}
                  className={INPUT_CLASS}
                />
              </div>
              <div className="md:col-span-2">
                <button type="submit" disabled={submit.isPending} className={BUTTON_CLASS}>
                  {submit.isPending ? "Envoi…" : "Déclarer mon paiement"}
                </button>
                {hasPending ? (
                  <span className="ml-3 text-[12px] text-muted-foreground">
                    Un paiement est déjà en attente de vérification.
                  </span>
                ) : null}
              </div>
            </form>
          )}
        </Panel>
      </Section>

      <Section title="Historique des paiements">
        {payments.isPending ? <LoadingBlock /> : null}
        {payments.error ? <ErrorBlock message={payments.error.message} /> : null}
        {payments.data && payments.data.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">
            Aucun paiement déclaré pour l'instant.
          </p>
        ) : null}
        {payments.data && payments.data.length > 0 ? (
          <ul className="divide-y divide-border rounded-lg border border-border bg-card">
            {payments.data.map((p) => (
              <li
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]"
              >
                <span>
                  <span className="font-medium">{money(p.amount)}</span> · {dateFr(p.paid_at)} ·
                  réf. {p.transaction_reference}
                  {p.status === "rejected" && p.rejection_reason ? (
                    <span className="block text-late">Motif du refus : {p.rejection_reason}</span>
                  ) : null}
                </span>
                <Tag
                  tone={
                    p.status === "verified" ? "ok" : p.status === "rejected" ? "late" : "partial"
                  }
                >
                  {PAYMENT_STATUS_LABELS[p.status] ?? p.status}
                </Tag>
              </li>
            ))}
          </ul>
        ) : null}
      </Section>
    </div>
  );
}
