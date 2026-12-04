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
          className="h-9 rounded-md border border-border bg-card px-2 text-[13px]"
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
        <TableWrap
          minWidth={820}
          footer={
            <>
              <span>{pager.totalItems} bail(aux)</span>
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
              <Th>Logement</Th>
              <Th>Locataire</Th>
              <Th>Période</Th>
              <Th>Loyer</Th>
              <Th>Caution</Th>
              <Th>Statut</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? <EmptyRow colSpan={7} label="Aucun bail." /> : null}
            {pager.pageItems.map((l) => (
              <tr key={l.id} className="border-t border-border">
                <Td className="font-medium">{unitLabel(l.unit_id)}</Td>
                <Td>{tenantName(l.tenant_id)}</Td>
                <Td>
                  {dateFr(l.start_date)} → {l.end_date ? dateFr(l.end_date) : "sans fin"}
                </Td>
                <Td>
                  {money(l.monthly_rent)}{" "}
                  <span className="text-faint">
                    · {labelOf(PAYMENT_FREQUENCIES, l.payment_frequency)}, le {l.payment_due_day}
                  </span>
                </Td>
                <Td>{money(l.deposit_amount)}</Td>
                <Td>
                  <Tag tone={l.status === "active" ? "ok" : "neutral"}>
                    {labelOf(LEASE_STATUSES, l.status)}
                  </Tag>
                </Td>
                <Td className="text-right">
                  {l.status === "active" ? (
                    <button
                      className="text-[12px] text-late underline disabled:opacity-40"
                      {...ro}
                      onClick={() =>
                        window.confirm(
                          `Résilier le bail de ${tenantName(l.tenant_id)} (${unitLabel(l.unit_id)}) ?`,
                        ) && terminate.mutate(l)
                      }
                    >
                      Résilier
                    </button>
                  ) : null}
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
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
