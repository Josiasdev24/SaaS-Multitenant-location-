import { useRef, useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { ArrowLeft, Bath, BedDouble, DoorOpen, ImagePlus, MapPin, Ruler, Users, Wallet } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  BUTTON_OUTLINE_CLASS,
  EmptyState,
  ErrorBlock,
  Kpi,
  KpiGrid,
  LoadingBlock,
  Section,
  Tag,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { throwIfError } from "@/lib/db-errors";
import { money } from "@/lib/format";
import { PROPERTY_TYPES, UNIT_STATUSES, UNIT_TYPES, labelOf } from "@/lib/labels";
import { PROPERTIES_KEY, propertyKey } from "@/lib/query-keys";
import { useCurrentUser } from "@/lib/session";
import {
  emptyToNull,
  formToObject,
  parseOrThrow,
  propertySchema,
  unitSchema,
} from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/proprietes/$propertyId")({
  head: () => ({ meta: [{ title: "Propriété" }] }),
  component: PropertyPage,
});

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function PropertyPage() {
  const { propertyId } = Route.useParams();
  const navigate = useNavigate();
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const orgId = user?.organization?.id ?? "";
  const queryClient = useQueryClient();
  const key = propertyKey(propertyId);
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: key });
    queryClient.invalidateQueries({ queryKey: PROPERTIES_KEY });
  };

  const [editingProperty, setEditingProperty] = useState(false);
  const [unitDialog, setUnitDialog] = useState<{ id: string | null } | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  const data = useQuery({
    queryKey: key,
    queryFn: async () => {
      const [p, u, i] = await Promise.all([
        supabase.from("properties").select("*").eq("id", propertyId).maybeSingle(),
        supabase.from("units_view").select("*").eq("property_id", propertyId).order("unit_number"),
        supabase
          .from("property_images")
          .select("*")
          .eq("property_id", propertyId)
          .is("unit_id", null)
          .order("created_at"),
      ]);
      throwIfError(p.error);
      throwIfError(u.error);
      throwIfError(i.error);
      const images = i.data ?? [];
      const urls = new Map<string, string>();
      if (images.length > 0) {
        const signed = await supabase.storage.from("property-images").createSignedUrls(
          images.map((x) => x.image_url),
          3600,
        );
        if (signed.error) throw new Error(signed.error.message);
        for (const item of signed.data) {
          if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
        }
      }
      return {
        property: p.data,
        units: u.data ?? [],
        images: images.map((x) => ({ ...x, url: urls.get(x.image_url) ?? null })),
      };
    },
  });

  const saveProperty = useMutation({
    mutationFn: async (form: FormData) => {
      const v = parseOrThrow(propertySchema, formToObject(form));
      const { error } = await supabase
        .from("properties")
        .update(emptyToNull(v))
        .eq("id", propertyId);
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Propriété modifiée.");
      setEditingProperty(false);
      refresh();
    },
    onError: (e: Error) => toast.error("Modification impossible", { description: e.message }),
  });

  const setArchived = useMutation({
    mutationFn: async (archived: boolean) => {
      const { error } = await supabase
        .from("properties")
        .update({ status: archived ? "archived" : "active" })
        .eq("id", propertyId);
      throwIfError(error);
    },
    onSuccess: refresh,
    onError: (e: Error) => toast.error("Opération impossible", { description: e.message }),
  });

  const deleteProperty = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("properties").delete().eq("id", propertyId);
      throwIfError(error, {
        onForeignKey:
          "Suppression impossible : cette propriété a des logements, des baux ou des charges. Archivez-la plutôt.",
      });
    },
    onSuccess: () => {
      toast.success("Propriété supprimée.");
      queryClient.invalidateQueries({ queryKey: PROPERTIES_KEY });
      navigate({ to: "/proprietes", replace: true });
    },
    onError: (e: Error) => toast.error("Suppression impossible", { description: e.message }),
  });

  const saveUnit = useMutation({
    mutationFn: async (input: { id: string | null; form: FormData }) => {
      const v = parseOrThrow(unitSchema, formToObject(input.form));
      const row = {
        unit_number: v.unit_number,
        unit_type: v.unit_type,
        monthly_rent: v.monthly_rent,
        status: v.status,
        bedrooms: v.bedrooms ?? null,
        bathrooms: v.bathrooms ?? null,
        surface_area: v.surface_area ?? null,
        description: v.description ? v.description : null,
      };
      const { error } = input.id
        ? await supabase.from("units").update(row).eq("id", input.id)
        : await supabase.from("units").insert({ ...row, property_id: propertyId });
      throwIfError(error, { onForeignKey: "Ce logement est lié à un bail." });
    },
    onSuccess: () => {
      toast.success("Logement enregistré.");
      setUnitDialog(null);
      refresh();
    },
    onError: (e: Error) => toast.error("Enregistrement impossible", { description: e.message }),
  });

  const deleteUnit = useMutation({
    mutationFn: async (id: string) => {
      const { error } = await supabase.from("units").delete().eq("id", id);
      throwIfError(error, {
        onForeignKey:
          "Suppression impossible : ce logement a un historique de baux. Passez-le en « Inactif ».",
      });
    },
    onSuccess: () => {
      toast.success("Logement supprimé.");
      refresh();
    },
    onError: (e: Error) => toast.error("Suppression impossible", { description: e.message }),
  });

  const upload = useMutation({
    mutationFn: async (files: File[]) => {
      const hasPrimary = (data.data?.images ?? []).some((i) => i.is_primary);
      let first = !hasPrimary;
      for (const file of files) {
        if (!file.type.startsWith("image/"))
          throw new Error(`« ${file.name} » n'est pas une image.`);
        if (file.size > MAX_IMAGE_BYTES) throw new Error(`« ${file.name} » dépasse 5 Mo.`);
        const ext = (file.name.split(".").pop() ?? "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
        const path = `${orgId}/${propertyId}/${crypto.randomUUID()}.${ext || "jpg"}`;
        const up = await supabase.storage
          .from("property-images")
          .upload(path, file, { contentType: file.type });
        if (up.error) throw new Error(up.error.message);
        const { error } = await supabase
          .from("property_images")
          .insert({ property_id: propertyId, image_url: path, is_primary: first });
        if (error) {
          await supabase.storage.from("property-images").remove([path]);
          throwIfError(error);
        }
        first = false;
      }
    },
    onSuccess: () => {
      toast.success("Photo(s) ajoutée(s).");
      refresh();
    },
    onError: (e: Error) => {
      toast.error("Ajout de photo impossible", { description: e.message });
      refresh();
    },
  });

  const makePrimary = useMutation({
    mutationFn: async (id: string) => {
      const current = (data.data?.images ?? []).find((i) => i.is_primary);
      if (current) {
        const r = await supabase
          .from("property_images")
          .update({ is_primary: false })
          .eq("id", current.id);
        throwIfError(r.error);
      }
      const { error } = await supabase
        .from("property_images")
        .update({ is_primary: true })
        .eq("id", id);
      throwIfError(error);
    },
    onSuccess: refresh,
    onError: (e: Error) => {
      toast.error("Opération impossible", { description: e.message });
      refresh();
    },
  });

  const removeImage = useMutation({
    mutationFn: async (img: { id: string; image_url: string }) => {
      const { error } = await supabase.from("property_images").delete().eq("id", img.id);
      throwIfError(error);
      const rm = await supabase.storage.from("property-images").remove([img.image_url]);
      if (rm.error) throw new Error(rm.error.message);
    },
    onSuccess: refresh,
    onError: (e: Error) => {
      toast.error("Suppression impossible", { description: e.message });
      refresh();
    },
  });

  if (data.isPending) return <LoadingBlock />;
  if (data.error) return <ErrorBlock message={data.error.message} />;
  const { property, units, images } = data.data;
  if (!property) {
    return (
      <div className="space-y-4">
        <p className="text-[14px]">Propriété introuvable.</p>
        <Link to="/proprietes" className="text-primary underline">
          Retour aux propriétés
        </Link>
      </div>
    );
  }
  const editingUnit = unitDialog?.id ? units.find((u) => u.id === unitDialog.id) : undefined;
  const ro = { disabled: !canWrite, title: canWrite ? undefined : "Espace en lecture seule" };

  const cover = images.find((i) => i.is_primary && i.url) ?? images.find((i) => i.url);
  const activeUnits = units.filter((u) => u.status !== "inactive");
  const occupied = activeUnits.filter((u) => u.is_occupied).length;
  const monthlyTotal = activeUnits.reduce((sum, u) => sum + Number(u.monthly_rent ?? 0), 0);
  const place = [property.address, property.neighborhood, property.city].filter(Boolean).join(", ");

  return (
    <div className="space-y-6 md:space-y-8">
      <Link
        to="/proprietes"
        className="inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Toutes les propriétés
      </Link>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
        <div className="relative h-44 bg-secondary sm:h-60">
          {cover?.url ? (
            <img
              src={cover.url}
              alt={`Photo de ${property.name}`}
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-primary/50">
              <ImagePlus className="h-10 w-10" strokeWidth={1.25} aria-hidden="true" />
              <span className="text-[13px]">Ajoutez une photo pour personnaliser cette fiche</span>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-start justify-between gap-4 p-4 md:p-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-[24px] md:text-[28px]">{property.name}</h1>
              <Tag tone="accent">{labelOf(PROPERTY_TYPES, property.property_type)}</Tag>
              {property.status === "archived" ? <Tag>Archivée</Tag> : null}
            </div>
            <p className="mt-1.5 flex items-center gap-1.5 text-[14px] text-muted-foreground">
              <MapPin className="h-4 w-4 shrink-0" aria-hidden="true" />
              {place || "Adresse non renseignée"}
            </p>
            {property.description ? (
              <p className="mt-3 max-w-2xl text-[14px]">{property.description}</p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className={BUTTON_OUTLINE_CLASS} {...ro} onClick={() => setEditingProperty(true)}>
              Modifier
            </button>
            <button
              className={BUTTON_OUTLINE_CLASS}
              {...ro}
              onClick={() => setArchived.mutate(property.status !== "archived")}
            >
              {property.status === "archived" ? "Réactiver" : "Archiver"}
            </button>
            <button
              className={`${BUTTON_OUTLINE_CLASS} text-late`}
              {...ro}
              onClick={() =>
                window.confirm(`Supprimer définitivement « ${property.name} » ?`) &&
                deleteProperty.mutate()
              }
            >
              Supprimer
            </button>
          </div>
        </div>
      </div>

      <KpiGrid>
        <Kpi label="Logements" value={activeUnits.length} icon={DoorOpen} />
        <Kpi
          label="Occupés"
          value={`${occupied} / ${activeUnits.length}`}
          icon={Users}
          tone="ok"
          hint={
            activeUnits.length > 0
              ? `${Math.round((occupied / activeUnits.length) * 100)} % d'occupation`
              : undefined
          }
        />
        <Kpi label="Loyers mensuels (tous logements)" value={money(monthlyTotal)} icon={Wallet} tone="info" />
      </KpiGrid>

      <Section
        title="Logements"
        action={
          <button className={BUTTON_CLASS} {...ro} onClick={() => setUnitDialog({ id: null })}>
            Ajouter un logement
          </button>
        }
      >
        {units.length === 0 ? (
          <EmptyState
            icon={DoorOpen}
            title="Aucun logement dans cette propriété"
            description="Ajoutez chaque appartement, chambre, boutique ou maison à louer. Vous pourrez ensuite y rattacher un locataire par un bail."
          />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {units.map((u) => (
              <li
                key={u.id ?? ""}
                className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 shadow-card"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="truncate text-[15px] font-bold">{u.unit_number}</h3>
                    <p className="text-[13px] text-muted-foreground">{labelOf(UNIT_TYPES, u.unit_type)}</p>
                  </div>
                  {u.is_occupied ? <Tag tone="ok">Occupé</Tag> : <Tag tone="partial">Vacant</Tag>}
                </div>
                <div className="num-display text-[20px]">
                  {money(u.monthly_rent)} <span className="text-[12px] font-medium text-muted-foreground">/ mois</span>
                </div>
                {u.bedrooms || u.bathrooms || u.surface_area ? (
                  <p className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                    {u.bedrooms ? (
                      <span className="inline-flex items-center gap-1.5">
                        <BedDouble className="h-4 w-4" aria-hidden="true" /> {u.bedrooms} ch.
                      </span>
                    ) : null}
                    {u.bathrooms ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Bath className="h-4 w-4" aria-hidden="true" /> {u.bathrooms} sdb
                      </span>
                    ) : null}
                    {u.surface_area ? (
                      <span className="inline-flex items-center gap-1.5">
                        <Ruler className="h-4 w-4" aria-hidden="true" /> {u.surface_area} m²
                      </span>
                    ) : null}
                  </p>
                ) : null}
                <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3 text-[13px]">
                  <span className="text-muted-foreground">{labelOf(UNIT_STATUSES, u.status)}</span>
                  <span className="flex items-center gap-3">
                    <button
                      className="font-medium text-primary hover:underline disabled:opacity-40"
                      {...ro}
                      onClick={() => u.id && setUnitDialog({ id: u.id })}
                    >
                      Modifier
                    </button>
                    <button
                      className="font-medium text-late hover:underline disabled:opacity-40"
                      {...ro}
                      onClick={() =>
                        u.id &&
                        window.confirm(`Supprimer le logement « ${u.unit_number} » ?`) &&
                        deleteUnit.mutate(u.id)
                      }
                    >
                      Supprimer
                    </button>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section
        title="Photos"
        action={
          <>
            <input
              ref={fileInput}
              type="file"
              accept="image/*"
              multiple
              hidden
              onChange={(e) => {
                const files = Array.from(e.target.files ?? []);
                e.target.value = "";
                if (files.length) upload.mutate(files);
              }}
            />
            <button
              className={BUTTON_CLASS}
              disabled={!canWrite || upload.isPending}
              onClick={() => fileInput.current?.click()}
            >
              {upload.isPending ? "Envoi…" : "Ajouter des photos"}
            </button>
          </>
        }
      >
        {images.length === 0 ? (
          <EmptyState
            icon={ImagePlus}
            title="Aucune photo pour l'instant"
            description="Une belle photo de la façade apparaîtra sur la liste de vos propriétés. Formats image, 5 Mo maximum chacune."
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
            {images.map((img) => (
              <figure
                key={img.id}
                className="overflow-hidden rounded-xl border border-border bg-card shadow-card"
              >
                {img.url ? (
                  <img
                    src={img.url}
                    alt={img.caption ?? property.name}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                ) : (
                  <div className="aspect-[4/3] bg-muted" />
                )}
                <figcaption className="flex items-center justify-between gap-2 p-2.5 text-[12px]">
                  {img.is_primary ? (
                    <Tag tone="ok">Principale</Tag>
                  ) : (
                    <button
                      className="font-medium text-primary hover:underline disabled:opacity-40"
                      {...ro}
                      onClick={() => makePrimary.mutate(img.id)}
                    >
                      Définir principale
                    </button>
                  )}
                  <button
                    className="font-medium text-late hover:underline disabled:opacity-40"
                    {...ro}
                    onClick={() =>
                      window.confirm("Supprimer cette photo ?") && removeImage.mutate(img)
                    }
                  >
                    Supprimer
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </Section>

      <FormDialog
        key={`p-${property.updated_at}-${editingProperty}`}
        open={editingProperty}
        onOpenChange={setEditingProperty}
        title="Modifier la propriété"
        onSubmit={(f) => saveProperty.mutate(f)}
        busy={saveProperty.isPending}
      >
        <TextField
          label="Nom *"
          name="name"
          required
          maxLength={200}
          defaultValue={property.name}
          wide
        />
        <SelectField
          label="Type *"
          name="property_type"
          options={PROPERTY_TYPES}
          defaultValue={property.property_type}
        />
        <TextField label="Ville" name="city" maxLength={200} defaultValue={property.city ?? ""} />
        <TextField
          label="Quartier"
          name="neighborhood"
          maxLength={200}
          defaultValue={property.neighborhood ?? ""}
        />
        <TextField
          label="Adresse"
          name="address"
          maxLength={300}
          defaultValue={property.address ?? ""}
        />
        <TextField
          label="Description"
          name="description"
          maxLength={2000}
          defaultValue={property.description ?? ""}
          wide
        />
      </FormDialog>

      <FormDialog
        key={`u-${unitDialog?.id ?? "new"}-${unitDialog !== null}`}
        open={unitDialog !== null}
        onOpenChange={(o) => !o && setUnitDialog(null)}
        title={editingUnit ? "Modifier le logement" : "Nouveau logement"}
        onSubmit={(form) => unitDialog && saveUnit.mutate({ id: unitDialog.id, form })}
        busy={saveUnit.isPending}
      >
        <TextField
          label="Numéro / nom *"
          name="unit_number"
          required
          maxLength={100}
          defaultValue={editingUnit?.unit_number ?? ""}
        />
        <SelectField
          label="Type *"
          name="unit_type"
          options={UNIT_TYPES}
          defaultValue={editingUnit?.unit_type ?? "apartment"}
        />
        <TextField
          label="Loyer mensuel (FCFA) *"
          name="monthly_rent"
          type="number"
          required
          min={0}
          step="1"
          defaultValue={editingUnit?.monthly_rent ?? 0}
        />
        <SelectField
          label="Statut *"
          name="status"
          options={UNIT_STATUSES}
          defaultValue={editingUnit?.status ?? "available"}
        />
        <TextField
          label="Chambres"
          name="bedrooms"
          type="number"
          min={0}
          defaultValue={editingUnit?.bedrooms ?? ""}
        />
        <TextField
          label="Salles de bain"
          name="bathrooms"
          type="number"
          min={0}
          defaultValue={editingUnit?.bathrooms ?? ""}
        />
        <TextField
          label="Surface (m²)"
          name="surface_area"
          type="number"
          min={0}
          step="0.01"
          defaultValue={editingUnit?.surface_area ?? ""}
        />
        <TextField
          label="Description"
          name="description"
          maxLength={2000}
          defaultValue={editingUnit?.description ?? ""}
          wide
        />
      </FormDialog>
    </div>
  );
}
