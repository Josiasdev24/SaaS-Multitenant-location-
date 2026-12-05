import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_OUTLINE_CLASS,
  ErrorBlock,
  Kpi,
  KpiGrid,
  LoadingBlock,
  PageHeader,
  Section,
  Tag,
} from "@/components/kit";
import { ChangePasswordButton } from "@/components/change-password-button";
import { dateFr, money } from "@/lib/format";
import { PAYMENT_METHODS, STATE_LABELS } from "@/lib/subscription";
import type { SubscriptionState } from "@/lib/session";
import { parseOrThrow, rejectionSchema } from "@/lib/validation";

/**
 * Espace de la plateforme (super-administrateur) : vérification manuelle des paiements d'abonnement,
 * suspension / réactivation des comptes. Il ne lit jamais les données métier des clients :
 * les fonctions admin_* ne renvoient que des informations de compte et d'abonnement.
 */
export const Route = createFileRoute("/plateforme")({
  ssr: false,
  head: () => ({ meta: [{ title: "Plateforme" }, { name: "robots", content: "noindex" }] }),
  beforeLoad: async () => {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) throw redirect({ to: "/auth" });
  },
  component: PlatformPage,
});

const KEYS = {
  access: ["platform", "access"],
  stats: ["platform", "stats"],
  pending: ["platform", "pending-payments"],
  orgs: ["platform", "organizations"],
  regs: ["platform", "registrations"],
  history: ["platform", "payment-history"],
  activity: ["platform", "activity"],
} as const;

const ACTION_LABELS: Record<string, string> = {
  INSERT: "création",
  UPDATE: "modification",
  DELETE: "suppression",
};
const ENTITY_LABELS: Record<string, string> = {
  organizations: "organisation",
  organization_members: "membre",
  subscriptions: "abonnement",
  subscription_payments: "paiement d'abonnement",
};

function methodLabel(value: string): string {
  return PAYMENT_METHODS.find((m) => m.value === value)?.label ?? value;
}

function PlatformPage() {
  const queryClient = useQueryClient();
  const refreshAll = () => queryClient.invalidateQueries({ queryKey: ["platform"] });

  const access = useQuery({
    queryKey: KEYS.access,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("is_super_admin");
      if (error) throw new Error(error.message);
      return data === true;
    },
  });
  const enabled = access.data === true;

  const stats = useQuery({
    queryKey: KEYS.stats,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_platform_stats");
      if (error) throw new Error(error.message);
      return data as Record<string, number>;
    },
  });
  const pending = useQuery({
    queryKey: KEYS.pending,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_subscription_payments", {
        p_status: "pending",
        p_limit: 100,
      });
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const orgs = useQuery({
    queryKey: KEYS.orgs,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_list_organizations");
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const regs = useQuery({
    queryKey: KEYS.regs,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_recent_registrations", { p_limit: 5 });
      if (error) throw new Error(error.message);
      return data;
    },
  });

  const history = useQuery({
    queryKey: KEYS.history,
    enabled,
    queryFn: async () => {
      const [v, r] = await Promise.all([
        supabase.rpc("admin_list_subscription_payments", { p_status: "verified", p_limit: 30 }),
        supabase.rpc("admin_list_subscription_payments", { p_status: "rejected", p_limit: 30 }),
      ]);
      if (v.error) throw new Error(v.error.message);
      if (r.error) throw new Error(r.error.message);
      return [...(v.data ?? []), ...(r.data ?? [])]
        .sort((a, b) =>
          (b.verified_at ?? b.created_at).localeCompare(a.verified_at ?? a.created_at),
        )
        .slice(0, 30);
    },
  });
  const activity = useQuery({
    queryKey: KEYS.activity,
    enabled,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("admin_recent_activity", { p_limit: 30 });
      if (error) throw new Error(error.message);
      return data;
    },
  });
  const [orgSearch, setOrgSearch] = useState("");

  const verify = useMutation({
    mutationFn: async (input: { id: string; approve: boolean; reason?: string }) => {
      const { error } = await supabase.rpc("admin_verify_subscription_payment", {
        p_payment: input.id,
        p_approve: input.approve,
        ...(input.reason !== undefined ? { p_reason: input.reason } : {}),
      });
      if (error) throw new Error(error.message);
      return input.approve;
    },
    onSuccess: (approved) => {
      toast.success(
        approved ? "Paiement validé : abonnement activé ou prolongé." : "Paiement refusé.",
      );
      refreshAll();
    },
    onError: (err: Error) => toast.error("Opération impossible", { description: err.message }),
  });

  const orgAction = useMutation({
    mutationFn: async (input: {
      org: string;
      action: "suspend" | "reactivate" | "block" | "unblock";
    }) => {
      const { org, action } = input;
      const res =
        action === "suspend"
          ? await supabase.rpc("admin_suspend_subscription", { p_org: org })
          : action === "reactivate"
            ? await supabase.rpc("admin_reactivate_subscription", { p_org: org })
            : await supabase.rpc("admin_set_organization_status", {
                p_org: org,
                p_status: action === "block" ? "suspended" : "active",
              });
      if (res.error) throw new Error(res.error.message);
    },
    onSuccess: () => {
      toast.success("Modification enregistrée.");
      refreshAll();
    },
    onError: (err: Error) => toast.error("Opération impossible", { description: err.message }),
  });

  const [rejecting, setRejecting] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  function reject(id: string) {
    try {
      const v = parseOrThrow(rejectionSchema, { reason });
      verify.mutate(
        { id, approve: false, reason: v.reason },
        {
          onSuccess: () => {
            setRejecting(null);
            setReason("");
          },
        },
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Données invalides.");
    }
  }

  if (access.isPending)
    return (
      <div className="p-8">
        <LoadingBlock />
      </div>
    );
  if (access.error)
    return (
      <div className="p-8">
        <ErrorBlock message={access.error.message} />
      </div>
    );
  if (!enabled) {
    return (
      <div className="p-8 text-[14px]">
        <p className="font-medium">Accès réservé à la plateforme.</p>
        <a href="/" className="mt-4 inline-block rounded-md border px-3 py-1.5">
          Retour
        </a>
      </div>
    );
  }

  const s = stats.data;
  return (
    <div className="mx-auto max-w-[1100px] space-y-8 px-4 py-8 md:px-6">
      <PageHeader
        title="Plateforme"
        subtitle="Vérification des paiements d'abonnement et gestion des comptes."
        right={
          <div className="flex gap-2">
            <ChangePasswordButton className={BUTTON_OUTLINE_CLASS} />
            <button
              className={BUTTON_OUTLINE_CLASS}
              onClick={() => supabase.auth.signOut().then(() => window.location.assign("/auth"))}
            >
              Se déconnecter
            </button>
          </div>
        }
      />

      {stats.error ? <ErrorBlock message={stats.error.message} /> : null}
      {s ? (
        <KpiGrid>
          <Kpi label="Organisations" value={String(s["total_organizations"] ?? 0)} />
          <Kpi label="Abonnements actifs" value={String(s["active_subscriptions"] ?? 0)} />
          <Kpi label="En période de grâce" value={String(s["grace_subscriptions"] ?? 0)} />
          <Kpi label="Expirés" value={String(s["expired_subscriptions"] ?? 0)} />
          <Kpi label="En attente de 1er paiement" value={String(s["pending_subscriptions"] ?? 0)} />
          <Kpi label="Suspendus" value={String(s["suspended_subscriptions"] ?? 0)} />
          <Kpi label="Paiements à vérifier" value={String(s["pending_verifications"] ?? 0)} />
          <Kpi
            label="Revenu mensuel récurrent"
            value={money(s["monthly_recurring_revenue"] ?? 0)}
          />
        </KpiGrid>
      ) : null}

      <Section title="Paiements à vérifier">
        {pending.isPending ? <LoadingBlock /> : null}
        {pending.error ? <ErrorBlock message={pending.error.message} /> : null}
        {pending.data && pending.data.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">Aucun paiement en attente.</p>
        ) : null}
        <ul className="space-y-3">
          {(pending.data ?? []).map((p) => (
            <li key={p.id} className="rounded-lg border border-border bg-card p-4 text-[13px]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="font-medium">{p.organization_name}</div>
                  <div className="text-muted-foreground">
                    {money(p.amount)} · {methodLabel(p.payment_method)} · payé le{" "}
                    {dateFr(p.paid_at)} · réf. {p.transaction_reference}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    className={BUTTON_OUTLINE_CLASS}
                    disabled={verify.isPending}
                    onClick={() => {
                      if (
                        window.confirm(
                          `Confirmer la réception de ${money(p.amount)} (réf. ${p.transaction_reference}) ?`,
                        )
                      ) {
                        verify.mutate({ id: p.id, approve: true });
                      }
                    }}
                  >
                    Valider
                  </button>
                  <button
                    className={BUTTON_OUTLINE_CLASS}
                    onClick={() => {
                      setRejecting(p.id);
                      setReason("");
                    }}
                  >
                    Refuser
                  </button>
                </div>
              </div>
              {rejecting === p.id ? (
                <div className="mt-3 flex flex-wrap gap-2">
                  <input
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Motif du refus (obligatoire)"
                    maxLength={500}
                    className="h-9 min-w-[240px] flex-1 rounded-md border border-border bg-card px-3 text-[13px]"
                  />
                  <button
                    className={BUTTON_OUTLINE_CLASS}
                    disabled={verify.isPending}
                    onClick={() => reject(p.id)}
                  >
                    Confirmer le refus
                  </button>
                  <button className={BUTTON_OUTLINE_CLASS} onClick={() => setRejecting(null)}>
                    Annuler
                  </button>
                </div>
              ) : null}
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Organisations">
        <input
          value={orgSearch}
          onChange={(e) => setOrgSearch(e.target.value)}
          placeholder="Rechercher (organisation, propriétaire, e-mail)…"
          className="mb-3 h-10 w-full max-w-sm rounded-md border border-border bg-card px-3 text-[14px]"
        />
        {orgs.isPending ? <LoadingBlock /> : null}
        {orgs.error ? <ErrorBlock message={orgs.error.message} /> : null}
        {orgs.data && orgs.data.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">Aucune organisation pour l'instant.</p>
        ) : null}
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {(orgs.data ?? [])
            .filter(
              (o) =>
                !orgSearch.trim() ||
                `${o.name} ${o.owner_name} ${o.owner_email}`
                  .toLowerCase()
                  .includes(orgSearch.trim().toLowerCase()),
            )
            .map((o) => {
              const state = o.subscription_state as SubscriptionState;
              const blocked = o.status !== "active";
              return (
                <li
                  key={o.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-[13px]"
                >
                  <div>
                    <div className="font-medium">{o.name}</div>
                    <div className="text-muted-foreground">
                      {o.owner_name} · {o.owner_email}
                      {o.expires_at ? ` · expire le ${dateFr(o.expires_at)}` : ""}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag
                      tone={
                        state === "active"
                          ? "ok"
                          : state === "grace" || state === "pending"
                            ? "partial"
                            : "late"
                      }
                    >
                      {STATE_LABELS[state] ?? o.subscription_state}
                    </Tag>
                    {blocked ? <Tag tone="late">Compte bloqué</Tag> : null}
                    {state === "suspended" ? (
                      <button
                        className={BUTTON_OUTLINE_CLASS}
                        disabled={orgAction.isPending}
                        onClick={() => orgAction.mutate({ org: o.id, action: "reactivate" })}
                      >
                        Réactiver l'abonnement
                      </button>
                    ) : (
                      <button
                        className={BUTTON_OUTLINE_CLASS}
                        disabled={orgAction.isPending}
                        onClick={() =>
                          window.confirm(`Suspendre l'abonnement de « ${o.name} » ?`) &&
                          orgAction.mutate({ org: o.id, action: "suspend" })
                        }
                      >
                        Suspendre l'abonnement
                      </button>
                    )}
                    <button
                      className={BUTTON_OUTLINE_CLASS}
                      disabled={orgAction.isPending}
                      onClick={() => {
                        const msg = blocked
                          ? `Débloquer l'accès de « ${o.name} » ?`
                          : `Bloquer tout accès de « ${o.name} » ? Le propriétaire ne pourra plus se connecter à son espace.`;
                        if (window.confirm(msg))
                          orgAction.mutate({ org: o.id, action: blocked ? "unblock" : "block" });
                      }}
                    >
                      {blocked ? "Débloquer le compte" : "Bloquer le compte"}
                    </button>
                  </div>
                </li>
              );
            })}
        </ul>
      </Section>

      <Section title="Dernières inscriptions">
        {regs.error ? <ErrorBlock message={regs.error.message} /> : null}
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {(regs.data ?? []).map((r) => (
            <li key={r.id} className="flex justify-between gap-3 px-4 py-2.5 text-[13px]">
              <span>
                {r.name} <span className="text-muted-foreground">· {r.owner_email}</span>
              </span>
              <span className="text-muted-foreground">{dateFr(r.created_at)}</span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Historique des paiements d'abonnement">
        {history.error ? <ErrorBlock message={history.error.message} /> : null}
        {history.data && history.data.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">
            Aucun paiement vérifié ou refusé pour l'instant.
          </p>
        ) : null}
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {(history.data ?? []).map((p) => (
            <li key={p.id} className="flex flex-wrap justify-between gap-3 px-4 py-2.5 text-[13px]">
              <span>
                {p.organization_name}{" "}
                <span className="text-muted-foreground">
                  · {money(p.amount)} · réf. {p.transaction_reference}
                </span>
                {p.status === "rejected" && p.rejection_reason ? (
                  <span className="block text-late">Refusé : {p.rejection_reason}</span>
                ) : null}
              </span>
              <span className="flex items-center gap-2">
                <Tag tone={p.status === "verified" ? "ok" : "late"}>
                  {p.status === "verified" ? `Validé (${p.months_granted} mois)` : "Refusé"}
                </Tag>
                <span className="text-muted-foreground">
                  {dateFr(p.verified_at ?? p.created_at)}
                </span>
              </span>
            </li>
          ))}
        </ul>
      </Section>

      <Section title="Activité récente des comptes">
        {activity.error ? <ErrorBlock message={activity.error.message} /> : null}
        <ul className="divide-y divide-border rounded-lg border border-border bg-card">
          {(activity.data ?? []).map((a, i) => (
            <li key={i} className="flex justify-between gap-3 px-4 py-2.5 text-[13px]">
              <span>
                {a.organization_name ?? "—"}{" "}
                <span className="text-muted-foreground">
                  · {ACTION_LABELS[a.action] ?? a.action} ·{" "}
                  {ENTITY_LABELS[a.entity_type] ?? a.entity_type}
                </span>
              </span>
              <span className="text-muted-foreground">{dateFr(a.created_at)}</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-[11px] text-muted-foreground">
          Seuls les événements de compte et d'abonnement sont visibles ici : jamais les biens,
          locataires, loyers ou fichiers des clients.
        </p>
      </Section>
    </div>
  );
}
