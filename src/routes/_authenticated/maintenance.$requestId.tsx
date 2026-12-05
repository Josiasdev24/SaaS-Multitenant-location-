import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  BUTTON_OUTLINE_CLASS,
  EmptyRow,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Panel,
  Section,
  TableWrap,
  Tag,
  Td,
  Th,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { PropertyUnitFields } from "@/components/property-unit-fields";
import { throwIfError } from "@/lib/db-errors";
import { dateFr, money, todayISO } from "@/lib/format";
import { MAINT_PRIORITIES, MAINT_STATUSES, labelOf } from "@/lib/labels";
import { maintenanceRowFromForm } from "@/lib/maintenance";
import { DASHBOARD_KEY, MAINTENANCE_KEY } from "@/lib/query-keys";
import { useRefData } from "@/lib/ref-data";
import { useCurrentUser } from "@/lib/session";
import { formToObject, maintenanceCostSchema, parseOrThrow } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/maintenance/$requestId")({
  head: () => ({ meta: [{ title: "Demande de maintenance" }] }),
  component: MaintenanceDetailPage,
});

function MaintenanceDetailPage() {
  const { requestId } = Route.useParams();
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const ref = useRefData();
  const key = [...MAINTENANCE_KEY, requestId] as const;
  const [editing, setEditing] = useState(false);
  const [costOpen, setCostOpen] = useState(false);

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: MAINTENANCE_KEY });
    queryClient.invalidateQueries({ queryKey: DASHBOARD_KEY });
  };

  const data = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [r, c] = await Promise.all([
        supabase.from("maintenance_requests").select("*").eq("id", requestId).maybeSingle(),
        supabase
          .from("maintenance_expenses")
          .select("*")
          .eq("maintenance_request_id", requestId)
          .order("expense_date", { ascending: false }),
      ]);
      throwIfError(r.error);
      throwIfError(c.error);
      return { request: r.data, costs: c.data ?? [] };
    },
  });

  const save = useMutation({
    mutationFn: async (form: FormData) => {
      const { error } = await supabase
        .from("maintenance_requests")
        .update(maintenanceRowFromForm(form))
        .eq("id", requestId);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Demande modifiée.");
      setEditing(false);
      refresh();
    },
    onError: (e: Error) => toast.error("Modification impossible", { description: e.message }),
  });

  const setStatus = useMutation({
    mutationFn: async (status: string) => {
      const { error } = await supabase
        .from("maintenance_requests")
        .update({ status })
        .eq("id", requestId);
      throwIfError(error);
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error("Changement impossible", { description: e.message }),
  });

  const remove = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("maintenance_requests").delete().eq("id", requestId);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Demande supprimée.");
      refresh();
      navigate({ to: "/maintenance", replace: true });
    },
    onError: (e: Error) => toast.error("Suppression impossible", { description: e.message }),
  });

  const addCost = useMutation({
    mutationFn: async (form: FormData) => {
      const v = parseOrThrow(maintenanceCostSchema, formToObject(form));
      const { error } = await supabase.from("maintenance_expenses").insert({
        maintenance_request_id: requestId,
        amount: v.amount,
        expense_date: v.expense_date,
        description: v.description ? v.description : null,
      });
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Coût ajouté.");
      setCostOpen(false);
      refresh();
    },
    onError: (e: Error) => toast.error("Ajout impossible", { description: e.message }),
  });

  const removeCost = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("maintenance_expenses").delete().eq("id", id);
      throwIfError(error);
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error("Suppression impossible", { description: e.message }),
  });

  if (data.isPending) return <LoadingBlock />;
  if (data.error) return <ErrorBlock message={data.error.message} />;
  const { request, costs } = data.data;
  if (!request) {
    return (
      <div className="space-y-3">
        <p className="text-[14px]">Demande introuvable.</p>
        <Link to="/maintenance" className="text-primary underline">
          Retour
        </Link>
      </div>
    );
  }
  const total = costs.reduce((s, c) => s + c.amount, 0);
  const ro = { disabled: !canWrite, title: canWrite ? undefined : "Espace en lecture seule" };

  return (
    <div className="space-y-8">
      <PageHeader
        title={request.title}
        subtitle={`${request.unit_id ? ref.unitLabel(request.unit_id) : ref.propertyName(request.property_id)} · signalée le ${dateFr(request.reported_at)}`}
        right={
          <div className="flex flex-wrap gap-2">
            {request.status === "open" ? (
              <button
                className={BUTTON_OUTLINE_CLASS}
                {...ro}
                onClick={() => setStatus.mutate("in_progress")}
              >
                Démarrer
              </button>
            ) : null}
            {request.status === "open" || request.status === "in_progress" ? (
              <button
                className={BUTTON_OUTLINE_CLASS}
                {...ro}
                onClick={() => setStatus.mutate("resolved")}
              >
                Marquer résolue
              </button>
            ) : (
              <button
                className={BUTTON_OUTLINE_CLASS}
                {...ro}
                onClick={() => setStatus.mutate("open")}
              >
                Rouvrir
              </button>
            )}
            <button className={BUTTON_OUTLINE_CLASS} {...ro} onClick={() => setEditing(true)}>
              Modifier
            </button>
            <button
              className={BUTTON_OUTLINE_CLASS}
              {...ro}
              onClick={() =>
                window.confirm("Supprimer cette demande et ses coûts ?") && remove.mutate()
              }
            >
              Supprimer
            </button>
          </div>
        }
      />
      <Panel>
        <div className="flex flex-wrap items-center gap-3 text-[13px]">
          <Tag
            tone={
              request.status === "resolved"
                ? "ok"
                : request.status === "in_progress"
                  ? "partial"
                  : "neutral"
            }
          >
            {labelOf(MAINT_STATUSES, request.status)}
          </Tag>
          <Tag
            tone={request.priority === "urgent" || request.priority === "high" ? "late" : "neutral"}
          >
            Priorité {labelOf(MAINT_PRIORITIES, request.priority).toLowerCase()}
          </Tag>
          {request.resolved_at ? (
            <span className="text-muted-foreground">Résolue le {dateFr(request.resolved_at)}</span>
          ) : null}
        </div>
        {request.description ? <p className="mt-3 text-[13px]">{request.description}</p> : null}
      </Panel>

      <Section
        title={`Coûts · total ${money(total)}`}
        action={
          <button className={BUTTON_CLASS} {...ro} onClick={() => setCostOpen(true)}>
            Ajouter un coût
          </button>
        }
      >
        <TableWrap minWidth={520}>
          <thead>
            <tr>
              <Th>Date</Th>
              <Th>Description</Th>
              <Th>Montant</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {costs.length === 0 ? <EmptyRow colSpan={4} label="Aucun coût enregistré." /> : null}
            {costs.map((c) => (
              <tr key={c.id} className="border-t border-border">
                <Td>{dateFr(c.expense_date)}</Td>
                <Td>{c.description ?? "—"}</Td>
                <Td>{money(c.amount)}</Td>
                <Td className="text-right">
                  <button
                    className="text-[12px] text-late underline disabled:opacity-40"
                    {...ro}
                    onClick={() => window.confirm("Supprimer ce coût ?") && removeCost.mutate(c.id)}
                  >
                    Supprimer
                  </button>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      </Section>

      <FormDialog
        key={`me-${request.id}-${editing}`}
        open={editing}
        onOpenChange={setEditing}
        title="Modifier la demande"
        onSubmit={(f) => save.mutate(f)}
        busy={save.isPending}
      >
        <TextField
          label="Titre *"
          name="title"
          required
          maxLength={200}
          defaultValue={request.title}
          wide
        />
        <PropertyUnitFields
          requireProperty
          propertyId={request.property_id}
          unitId={request.unit_id}
        />
        <SelectField
          label="Priorité *"
          name="priority"
          options={MAINT_PRIORITIES}
          defaultValue={request.priority}
        />
        <SelectField
          label="Statut *"
          name="status"
          options={MAINT_STATUSES}
          defaultValue={request.status}
        />
        <TextField
          label="Description"
          name="description"
          maxLength={2000}
          defaultValue={request.description ?? ""}
          wide
        />
      </FormDialog>

      <FormDialog
        key={`mc-${costOpen}`}
        open={costOpen}
        onOpenChange={setCostOpen}
        title="Ajouter un coût"
        onSubmit={(f) => addCost.mutate(f)}
        busy={addCost.isPending}
      >
        <TextField label="Montant (FCFA) *" name="amount" type="number" required min={1} step="1" />
        <TextField
          label="Date *"
          name="expense_date"
          type="date"
          required
          defaultValue={todayISO()}
        />
        <TextField label="Description" name="description" maxLength={1000} wide />
      </FormDialog>
    </div>
  );
}
