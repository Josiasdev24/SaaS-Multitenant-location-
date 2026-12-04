import { Link, createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import {
  ErrorBlock,
  Kpi,
  KpiGrid,
  LoadingBlock,
  PageHeader,
  Panel,
  Section,
} from "@/components/kit";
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

  return (
    <div className="space-y-8">
      <PageHeader title="Tableau de bord" subtitle="Situation de vos biens aujourd'hui." />

      {empty ? (
        <Panel>
          <p className="text-[14px] font-medium">Bienvenue ! Commencez par :</p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-[13px]">
            <li>
              <Link to="/proprietes" className="text-primary underline">
                Ajouter une propriété
              </Link>{" "}
              et ses logements
            </li>
            <li>
              <Link to="/locataires" className="text-primary underline">
                Ajouter vos locataires
              </Link>
            </li>
            <li>
              <Link to="/baux" className="text-primary underline">
                Créer les baux
              </Link>
            </li>
          </ol>
        </Panel>
      ) : null}

      <KpiGrid>
        <Kpi label="Propriétés" value={s.properties} />
        <Kpi
          label="Logements"
          value={s.units}
          hint={`${s.occupied_units} occupé(s) · ${s.vacant_units} vacant(s)`}
        />
        <Kpi label="Taux d'occupation" value={occupancy === null ? "—" : `${occupancy} %`} />
        <Kpi label="Locataires" value={s.tenants} />
        <Kpi label="Loyers attendus ce mois" value={money(s.expected_rent)} />
        <Kpi label="Encaissé ce mois" value={money(s.collected_month)} />
        <Kpi
          label="Impayés"
          value={money(s.overdue_amount)}
          hint={`${s.overdue_count} facture(s) en retard`}
        />
        <Kpi label="Dépenses du mois" value={money(s.expenses_month)} />
        <Kpi label="Maintenance ouverte" value={s.open_maintenance} />
        <Kpi label="Baux finissant sous 60 jours" value={s.expiring_leases} />
      </KpiGrid>

      <div className="grid gap-8 lg:grid-cols-2">
        <Section title="Échéances des 14 prochains jours">
          {s.upcoming_dues.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Aucune échéance à venir.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {s.upcoming_dues.map((d) => (
                <li key={d.id} className="flex justify-between gap-3 px-4 py-2.5 text-[13px]">
                  <span>
                    {d.tenant_name} <span className="text-muted-foreground">· {d.unit_number}</span>
                  </span>
                  <span>
                    {money(d.balance)}{" "}
                    <span className="text-muted-foreground">le {dateFr(d.due_date)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <Section title="Derniers paiements">
          {s.recent_payments.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Aucun paiement enregistré.</p>
          ) : (
            <ul className="divide-y divide-border rounded-lg border border-border bg-card">
              {s.recent_payments.map((p) => (
                <li key={p.id} className="flex justify-between gap-3 px-4 py-2.5 text-[13px]">
                  <span>{p.tenant_name}</span>
                  <span>
                    {money(p.amount)}{" "}
                    <span className="text-muted-foreground">le {dateFr(p.payment_date)}</span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
      </div>
    </div>
  );
}
