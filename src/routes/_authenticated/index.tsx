import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import {
  Building2,
  CalendarClock,
  CircleCheck,
  FileSignature,
  HandCoins,
  TriangleAlert,
  Users,
  Wrench,
} from "lucide-react";

import {
  Avatar,
  ErrorBlock,
  Kpi,
  KpiGrid,
  LoadingBlock,
  PageHeader,
  Panel,
  ProgressBar,
  Donut,
  Section,
} from "@/components/kit";
import { useCurrentUser } from "@/lib/session";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money } from "@/lib/format";
import { DASHBOARD_KEY } from "@/lib/query-keys";

export const Route = createFileRoute("/_authenticated/")({
  head: () => ({ meta: [{ title: "Tableau de bord" }] }),
  component: DashboardPage,
});

/** Forme du JSON renvoyé par la fonction SQL dashboard_summary(). */
type Summary = {
  properties: number;
  units: number;
  occupied_units: number;
  vacant_units: number;
  tenants: number;
  expected_rent: number;
  collected_month: number;
  overdue_amount: number;
  overdue_count: number;
  expenses_month: number;
  open_maintenance: number;
  expiring_leases: number;
  upcoming_dues: {
    id: string;
    due_date: string;
    balance: number;
    tenant_name: string;
    unit_number: string;
  }[];
  recent_payments: { id: string; amount: number; payment_date: string; tenant_name: string }[];
};

function DashboardPage() {
  const { data: user } = useCurrentUser();
  const summary = useQuery({
    queryKey: DASHBOARD_KEY,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("dashboard_summary");
      throwIfError(error);
      return data as unknown as Summary;
    },
  });

  if (summary.isPending) return <LoadingBlock />;
  if (summary.error) return <ErrorBlock message={summary.error.message} />;
  const s = summary.data;
  const empty = s.properties === 0;
  const occupancy = s.units > 0 ? Math.round((s.occupied_units / s.units) * 100) : null;
  const firstName = user?.fullName?.split(" ")[0];
  const today = new Intl.DateTimeFormat("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());
  const collectRate = s.expected_rent > 0 ? Math.round((s.collected_month / s.expected_rent) * 100) : null;

  return (
    <div className="space-y-6 md:space-y-8">
      <PageHeader
        title={firstName ? `Bonjour ${firstName}` : "Tableau de bord"}
        subtitle={`${today.charAt(0).toUpperCase()}${today.slice(1)} · situation de vos biens aujourd'hui.`}
      />

      {empty ? (
        <Panel className="border-primary/20 bg-secondary/50">
          <p className="text-[15px] font-semibold">Bienvenue ! Voici comment démarrer</p>
          <ol className="mt-4 grid gap-3 md:grid-cols-3">
            {[
              { to: "/proprietes", icon: Building2, t: "Ajouter une propriété", d: "Avec ses logements." },
              { to: "/locataires", icon: Users, t: "Ajouter vos locataires", d: "Nom et contacts." },
              { to: "/baux", icon: FileSignature, t: "Créer les baux", d: "Les loyers se génèrent ensuite." },
            ].map((step, i) => (
              <li key={step.to}>
                <Link
                  to={step.to as "/proprietes" | "/locataires" | "/baux"}
                  className="flex h-full items-start gap-3 rounded-xl border border-border bg-card p-4 transition-shadow hover:shadow-pop"
                >
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-[13px] font-bold text-primary-foreground">
                    {i + 1}
                  </span>
                  <span>
                    <span className="block text-[14px] font-semibold">{step.t}</span>
                    <span className="block text-[13px] text-muted-foreground">{step.d}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ol>
        </Panel>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Panel className="lg:col-span-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="label-caps">Loyers du mois</div>
              <div className="num-display mt-2 text-[32px]">{money(s.collected_month)}</div>
              <div className="mt-1 text-[13px] text-muted-foreground">
                encaissés sur <span className="num font-medium text-foreground">{money(s.expected_rent)}</span>{" "}
                attendus
              </div>
            </div>
            {collectRate !== null ? (
              <div className="text-right">
                <div className="num-display text-[26px]">{collectRate} %</div>
                <div className="text-[12px] text-muted-foreground">taux d'encaissement</div>
              </div>
            ) : null}
          </div>
          <ProgressBar
            className="mt-4 h-2.5"
            value={s.collected_month}
            max={s.expected_rent}
            label="Taux d'encaissement du mois"
            tone="ok"
          />
          {s.overdue_count > 0 ? (
            <Link
              to="/loyers"
              className="mt-5 flex items-center gap-3 rounded-lg border border-late/30 bg-late/5 px-3 py-2.5 text-[13px] text-late transition-colors hover:bg-late/10"
            >
              <TriangleAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="flex-1">
                <span className="num font-semibold">{money(s.overdue_amount)}</span> d'impayés sur{" "}
                {s.overdue_count} facture(s) en retard
              </span>
              <span className="font-semibold underline underline-offset-2">Voir</span>
            </Link>
          ) : !empty ? (
            <div className="mt-5 flex items-center gap-2 text-[13px] text-ok">
              <CircleCheck className="h-4 w-4" aria-hidden="true" /> Aucun impayé en cours.
            </div>
          ) : null}
        </Panel>

        <Panel className="flex items-center gap-5">
          <Donut
            value={s.occupied_units}
            max={s.units}
            label={occupancy === null ? "Aucun logement" : `Taux d'occupation ${occupancy} %`}
          >
            <span className="num-display text-[24px]">{occupancy === null ? "—" : `${occupancy} %`}</span>
            <span className="text-[11px] text-muted-foreground">occupation</span>
          </Donut>
          <div className="space-y-2 text-[13px]">
            <div>
              <span className="num text-[18px] font-bold">{s.occupied_units}</span>{" "}
              <span className="text-muted-foreground">occupé(s)</span>
            </div>
            <div>
              <span className="num text-[18px] font-bold">{s.vacant_units}</span>{" "}
              <span className="text-muted-foreground">vacant(s)</span>
            </div>
            <div className="text-[12px] text-muted-foreground">sur {s.units} logement(s)</div>
          </div>
        </Panel>
      </div>

      <KpiGrid>
        <Kpi label="Propriétés" value={s.properties} icon={Building2} />
        <Kpi label="Locataires" value={s.tenants} icon={Users} tone="info" />
        <Kpi label="Dépenses du mois" value={money(s.expenses_month)} icon={HandCoins} tone="partial" />
        <Kpi label="Maintenance ouverte" value={s.open_maintenance} icon={Wrench} tone="neutral" />
        <Kpi
          label="Baux finissant sous 60 jours"
          value={s.expiring_leases}
          icon={CalendarClock}
          tone={s.expiring_leases > 0 ? "partial" : "neutral"}
        />
      </KpiGrid>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section
          title="Échéances des 14 prochains jours"
          action={
            <Link to="/loyers" className="text-[13px] font-medium text-primary hover:underline">
              Tous les loyers
            </Link>
          }
        >
          {s.upcoming_dues.length === 0 ? (
            <Panel className="text-[13px] text-muted-foreground">Aucune échéance à venir.</Panel>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
              {s.upcoming_dues.map((d) => (
                <li key={d.id} className="flex items-center gap-3 px-4 py-3 text-[13px]">
                  <Avatar name={d.tenant_name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{d.tenant_name}</span>
                    <span className="block text-muted-foreground">
                      {d.unit_number} · le {dateFr(d.due_date)}
                    </span>
                  </span>
                  <span className="num font-semibold">{money(d.balance)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section
          title="Derniers paiements"
          action={
            <Link to="/paiements" className="text-[13px] font-medium text-primary hover:underline">
              Tous les paiements
            </Link>
          }
        >
          {s.recent_payments.length === 0 ? (
            <Panel className="text-[13px] text-muted-foreground">Aucun paiement enregistré.</Panel>
          ) : (
            <ul className="divide-y divide-border rounded-xl border border-border bg-card shadow-card">
              {s.recent_payments.map((p) => (
                <li key={p.id} className="flex items-center gap-3 px-4 py-3 text-[13px]">
                  <Avatar name={p.tenant_name} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{p.tenant_name}</span>
                    <span className="block text-muted-foreground">le {dateFr(p.payment_date)}</span>
                  </span>
                  <span className="num font-semibold text-ok">+ {money(p.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
