import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Building2, CalendarDays, FileSignature, User } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  Tag,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money, todayISO } from "@/lib/format";
import { LEASE_STATUSES, PAYMENT_FREQUENCIES, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { DASHBOARD_KEY, LEASES_KEY } from "@/lib/query-keys";
import { useCurrentUser } from "@/lib/session";
import { formToObject, leaseSchema, parseOrThrow } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/baux/")({
  head: () => ({ meta: [{ title: "Baux" }] }),
  component: LeasesPage,
});

function LeasesPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [unitId, setUnitId] = useState("");
  const [filter, setFilter] = useState("active");

  const data = useQuery({
    queryKey: LEASES_KEY,
    queryFn: async () => {
      const [l, t, u, p] = await Promise.all([
        supabase.from("leases").select("*").order("start_date", { ascending: false }),
        supabase.from("tenants").select("id, full_name").order("full_name"),
        supabase
          .from("units")
          .select("id, unit_number, property_id, monthly_rent, status")
          .order("unit_number"),
        supabase.from("properties").select("id, name"),
      ]);
      throwIfError(l.error);
      throwIfError(t.error);
      throwIfError(u.error);
      throwIfError(p.error);
      return {
        leases: l.data ?? [],
        tenants: t.data ?? [],
        units: u.data ?? [],
        properties: p.data ?? [],
      };
    },
  });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: LEASES_KEY });
    queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY });
    queryClient.invalidateQueries({ queryKey: ["property"] });
    queryClient.invalidateQueries({ queryKey: ["properties"] });
  };

  const create = useMutation({
    mutationFn: async (form: FormData) => {
      const v = parseOrThrow(leaseSchema, formToObject(form));
      const { error } = await supabase.from("leases").insert({
        unit_id: v.unit_id,
        tenant_id: v.tenant_id,
        start_date: v.start_date,
        end_date: v.end_date ? v.end_date : null,
        monthly_rent: v.monthly_rent,
        deposit_amount: v.deposit_amount,
        payment_due_day: v.payment_due_day,
        payment_frequency: v.payment_frequency,
        notes: v.notes ? v.notes : null,
      });
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Bail créé.");
      setOpen(false);
      refresh();
    },
    onError: (e: Error) => toast.error("Création impossible", { description: e.message }),
  });

  const terminate = useMutation({
    mutationFn: async (lease: { id: string; end_date: string | null }) => {
      const today = todayISO();
      const end = lease.end_date && lease.end_date < today ? lease.end_date : today;
      const { error } = await supabase
        .from("leases")
        .update({ status: "terminated", end_date: end })
        .eq("id", lease.id);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Bail résilié.");
      refresh();
    },
    onError: (e: Error) => toast.error("Résiliation impossible", { description: e.message }),
  });

  const tenantName = (id: string) => data.data?.tenants.find((t) => t.id === id)?.full_name ?? "—";
  const unitLabel = (id: string) => {
    const u = data.data?.units.find((x) => x.id === id);
    if (!u) return "—";
    const prop = data.data?.properties.find((p) => p.id === u.property_id)?.name;
    return `${prop ?? "?"} — ${u.unit_number}`;
  };

  const rows = useMemo(
    () => (data.data?.leases ?? []).filter((l) => filter === "all" || l.status === filter),
    [data.data, filter],
  );
  const pager = usePagination(rows, 20);

  const usableUnits = (data.data?.units ?? []).filter((u) => u.status !== "inactive");
  const selectedUnit = usableUnits.find((u) => u.id === unitId);
  const ro = { disabled: !canWrite, title: canWrite ? undefined : "Espace en lecture seule" };
  const noPrereq = data.data && (usableUnits.length === 0 || data.data.tenants.length === 0);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Baux"
        subtitle="Les contrats qui lient un locataire à un logement."
        right={
          <button
            className={BUTTON_CLASS}
            {...ro}
            onClick={() => {
              setUnitId("");
              setOpen(true);
            }}
          >
            Nouveau bail
          </button>
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="lease-filter" className="label-caps">
          Afficher
        </label>
        <select
          id="lease-filter"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          className="h-9 rounded-lg border border-input bg-card px-2 text-[13px]"
        >
          <option value="active">Baux en cours</option>
          <option value="expired">Baux expirés</option>
          <option value="terminated">Baux résiliés</option>
          <option value="all">Tous</option>
        </select>
      </div>
      {data.isPending ? <LoadingBlock /> : null}
      {data.error ? <ErrorBlock message={data.error.message} /> : null}
      {data.data ? (
        pager.pageItems.length === 0 ? (
          <EmptyState
            icon={FileSignature}
            title="Aucun bail"
            description={
              filter === "active"
                ? "Un bail relie un locataire à un logement et génère les loyers. Créez-le dès que vous avez ajouté un logement et un locataire."
                : "Aucun bail ne correspond à ce filtre."
            }
          />
        ) : (
          <>
            <ul className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
              {pager.pageItems.map((l) => (
                <li
                  key={l.id}
                  className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h2 className="flex items-center gap-1.5 truncate text-[15px] font-bold tracking-tight">
                        <Building2 className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
                        {unitLabel(l.unit_id)}
                      </h2>
                      <p className="mt-1 flex items-center gap-1.5 truncate text-[13px] text-muted-foreground">
                        <User className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {tenantName(l.tenant_id)}
                      </p>
                    </div>
                    <Tag tone={l.status === "active" ? "ok" : "neutral"}>
                      {labelOf(LEASE_STATUSES, l.status)}
                    </Tag>
                  </div>
                  <div>
                    <div className="num-display text-[22px]">{money(l.monthly_rent)}</div>
                    <div className="text-[12px] text-muted-foreground">
                      {labelOf(PAYMENT_FREQUENCIES, l.payment_frequency)} · échéance le{" "}
                      {l.payment_due_day}
                    </div>
                  </div>
                  <dl className="space-y-1 text-[13px]">
                    <div className="flex items-center gap-2">
                      <CalendarDays className="h-4 w-4 shrink-0 text-faint" aria-hidden="true" />
                      <dt className="sr-only">Période</dt>
                      <dd>
                        {dateFr(l.start_date)} → {l.end_date ? dateFr(l.end_date) : "sans fin"}
                      </dd>
                    </div>
                    <div className="text-muted-foreground">
                      Caution : <span className="num text-foreground">{money(l.deposit_amount)}</span>
                    </div>
                  </dl>
                  {l.status === "active" ? (
                    <div className="mt-auto border-t border-border pt-3 text-right">
                      <button
                        className="text-[13px] font-medium text-late hover:underline disabled:opacity-40"
                        {...ro}
                        onClick={() =>
                          window.confirm(
                            `Résilier le bail de ${tenantName(l.tenant_id)} (${unitLabel(l.unit_id)}) ?`,
                          ) && terminate.mutate(l)
                        }
                      >
                        Résilier ce bail
                      </button>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
              <span>{pager.totalItems} bail(aux)</span>
              <Pagination
                page={pager.page}
                totalPages={pager.totalPages}
                onPageChange={pager.setPage}
              />
            </div>
          </>
        )
      ) : null}

      <FormDialog
        key={`lease-${open}`}
        open={open}
        onOpenChange={setOpen}
        title="Nouveau bail"
        onSubmit={(f) => create.mutate(f)}
        busy={create.isPending}
      >
        {noPrereq ? (
          <p className="text-[13px] text-late md:col-span-2">
            Il faut au moins un logement et un locataire avant de créer un bail.
          </p>
        ) : null}
        <SelectField
          label="Logement *"
          name="unit_id"
          placeholder="Choisir…"
          required
          wide
          value={unitId}
          onChange={(e) => setUnitId(e.target.value)}
          options={usableUnits.map((u) => ({ value: u.id, label: unitLabel(u.id) }))}
        />
        <SelectField
          label="Locataire *"
          name="tenant_id"
          placeholder="Choisir…"
          required
          wide
          options={(data.data?.tenants ?? []).map((t) => ({ value: t.id, label: t.full_name }))}
        />
        <TextField
          label="Début *"
          name="start_date"
          type="date"
          required
          defaultValue={todayISO()}
        />
        <TextField label="Fin (vide = sans fin)" name="end_date" type="date" />
        <TextField
          key={`rent-${unitId}`}
          label="Loyer (FCFA) *"
          name="monthly_rent"
          type="number"
          required
          min={0}
          step="1"
          defaultValue={selectedUnit?.monthly_rent ?? 0}
        />
        <TextField
          label="Caution (FCFA)"
          name="deposit_amount"
          type="number"
          min={0}
          step="1"
          defaultValue={0}
        />
        <SelectField
          label="Périodicité *"
          name="payment_frequency"
          options={PAYMENT_FREQUENCIES}
          defaultValue="monthly"
        />
        <TextField
          label="Jour d'échéance (1-28) *"
          name="payment_due_day"
          type="number"
          required
          min={1}
          max={28}
          defaultValue={5}
        />
        <TextField label="Notes" name="notes" maxLength={2000} wide />
      </FormDialog>
    </div>
  );
}
