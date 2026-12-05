import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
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
import { PropertyUnitFields } from "@/components/property-unit-fields";
import { throwIfError } from "@/lib/db-errors";
import { dateFr } from "@/lib/format";
import { MAINT_PRIORITIES, MAINT_STATUSES, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { DASHBOARD_KEY, MAINTENANCE_KEY } from "@/lib/query-keys";
import { useRefData } from "@/lib/ref-data";
import { useCurrentUser } from "@/lib/session";
import { maintenanceRowFromForm } from "@/lib/maintenance";

export const Route = createFileRoute("/_authenticated/maintenance/")({
  head: () => ({ meta: [{ title: "Maintenance" }] }),
  component: MaintenancePage,
});

function MaintenancePage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const ref = useRefData();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("active");

  const requests = useQuery({
    queryKey: MAINTENANCE_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("maintenance_requests")
        .select("*")
        .order("reported_at", { ascending: false })
        .limit(1000);
      throwIfError(error);
      return data ?? [];
    },
  });

  const create = useMutation({
    mutationFn: async (form: FormData) => {
      const { error } = await supabase
        .from("maintenance_requests")
        .insert(maintenanceRowFromForm(form));
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Demande enregistrée.");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: MAINTENANCE_KEY });
      queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY });
    },
    onError: (e: Error) => toast.error("Enregistrement impossible", { description: e.message }),
  });

  const rows = useMemo(
    () =>
      (requests.data ?? []).filter((r) =>
        status === "all"
          ? true
          : status === "active"
            ? r.status === "open" || r.status === "in_progress"
            : r.status === status,
      ),
    [requests.data, status],
  );
  const pager = usePagination(rows, 25);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Maintenance"
        subtitle="Pannes, réparations et travaux, avec leur coût."
        right={
          <button
            className={BUTTON_CLASS}
            disabled={!canWrite}
            title={canWrite ? undefined : "Espace en lecture seule"}
            onClick={() => setOpen(true)}
          >
            Nouvelle demande
          </button>
        }
      />
      <div>
        <label htmlFor="maint-status" className="label-caps mr-3">
          Afficher
        </label>
        <select
          id="maint-status"
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="h-9 rounded-md border border-border bg-card px-2 text-[13px]"
        >
          <option value="active">À traiter (ouvertes et en cours)</option>
          <option value="resolved">Résolues</option>
          <option value="cancelled">Annulées</option>
          <option value="all">Toutes</option>
        </select>
      </div>
      {requests.isPending ? <LoadingBlock /> : null}
      {requests.error ? <ErrorBlock message={requests.error.message} /> : null}
      {requests.data ? (
        <TableWrap
          minWidth={800}
          footer={
            <>
              <span>{pager.totalItems} demande(s)</span>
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
              <Th>Titre</Th>
              <Th>Lieu</Th>
              <Th>Priorité</Th>
              <Th>Statut</Th>
              <Th>Signalée le</Th>
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? <EmptyRow colSpan={5} label="Aucune demande." /> : null}
            {pager.pageItems.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <Td>
                  <Link
                    to="/maintenance/$requestId"
                    params={{ requestId: r.id }}
                    className="font-medium text-primary underline-offset-2 hover:underline"
                  >
                    {r.title}
                  </Link>
                </Td>
                <Td>{r.unit_id ? ref.unitLabel(r.unit_id) : ref.propertyName(r.property_id)}</Td>
                <Td>
                  <Tag tone={r.priority === "urgent" || r.priority === "high" ? "late" : "neutral"}>
                    {labelOf(MAINT_PRIORITIES, r.priority)}
                  </Tag>
                </Td>
                <Td>
                  <Tag
                    tone={
                      r.status === "resolved"
                        ? "ok"
                        : r.status === "in_progress"
                          ? "partial"
                          : "neutral"
                    }
                  >
                    {labelOf(MAINT_STATUSES, r.status)}
                  </Tag>
                </Td>
                <Td>{dateFr(r.reported_at)}</Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : null}

      <FormDialog
        key={`m-${open}`}
        open={open}
        onOpenChange={setOpen}
        title="Nouvelle demande"
        onSubmit={(f) => create.mutate(f)}
        busy={create.isPending}
      >
        <TextField label="Titre *" name="title" required maxLength={200} wide />
        <PropertyUnitFields requireProperty />
        <SelectField
          label="Priorité *"
          name="priority"
          options={MAINT_PRIORITIES}
          defaultValue="medium"
        />
        <SelectField
          label="Statut *"
          name="status"
          options={MAINT_STATUSES.filter((s) => s.value !== "resolved" && s.value !== "cancelled")}
          defaultValue="open"
        />
        <TextField label="Description" name="description" maxLength={2000} wide />
      </FormDialog>
    </div>
  );
}
