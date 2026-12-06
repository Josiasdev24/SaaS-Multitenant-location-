import { useMemo, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Building2,
  Castle,
  Home,
  Landmark,
  MapPin,
  Search,
  Store,
  Trees,
  type LucideIcon,
} from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import {
  BUTTON_CLASS,
  EmptyState,
  ErrorBlock,
  LoadingBlock,
  PageHeader,
  Pagination,
  ProgressBar,
  Tag,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { throwIfError } from "@/lib/db-errors";
import { PROPERTY_TYPES, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { PROPERTIES_KEY } from "@/lib/query-keys";
import { useCurrentUser } from "@/lib/session";
import { emptyToNull, formToObject, parseOrThrow, propertySchema } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/proprietes/")({
  head: () => ({ meta: [{ title: "Propriétés" }] }),
  component: PropertiesPage,
});

const TYPE_ICONS: Record<string, LucideIcon> = {
  building: Building2,
  house: Home,
  villa: Castle,
  compound: Landmark,
  commercial: Store,
  land: Trees,
};

function PropertiesPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const properties = useQuery({
    queryKey: PROPERTIES_KEY,
    queryFn: async () => {
      const [p, u, im] = await Promise.all([
        supabase.from("properties").select("*").order("name"),
        supabase.from("units_view").select("id, property_id, is_occupied, status"),
        supabase
          .from("property_images")
          .select("property_id, image_url, is_primary, created_at")
          .is("unit_id", null)
          .order("created_at"),
      ]);
      throwIfError(p.error);
      throwIfError(u.error);
      throwIfError(im.error);
      // Photo de couverture : la principale, sinon la première ajoutée.
      const coverPath = new Map<string, string>();
      for (const img of im.data ?? []) {
        if (img.is_primary || !coverPath.has(img.property_id)) {
          coverPath.set(img.property_id, img.image_url);
        }
      }
      const covers = new Map<string, string>();
      if (coverPath.size > 0) {
        const paths = [...coverPath.values()];
        const signed = await supabase.storage.from("property-images").createSignedUrls(paths, 3600);
        // Une photo illisible ne doit pas empêcher d'afficher la liste : on retombe sur l'icône.
        if (!signed.error) {
          const byPath = new Map<string, string>();
          for (const item of signed.data) {
            if (item.path && item.signedUrl) byPath.set(item.path, item.signedUrl);
          }
          for (const [propertyId, path] of coverPath) {
            const url = byPath.get(path);
            if (url) covers.set(propertyId, url);
          }
        }
      }
      return { properties: p.data ?? [], units: u.data ?? [], covers };
    },
  });

  const create = useMutation({
    mutationFn: async (form: FormData) => {
      const v = parseOrThrow(propertySchema, formToObject(form));
      const { error } = await supabase.from("properties").insert(emptyToNull(v));
      throwIfError(error);
    },
    onSuccess: () => {
      toast.success("Propriété ajoutée.");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: PROPERTIES_KEY });
    },
    onError: (e: Error) => toast.error("Ajout impossible", { description: e.message }),
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (properties.data?.properties ?? [])
      .filter(
        (p) =>
          !q ||
          `${p.name} ${p.address ?? ""} ${p.city ?? ""} ${p.neighborhood ?? ""}`
            .toLowerCase()
            .includes(q),
      )
      .map((p) => {
        const units = (properties.data?.units ?? []).filter(
          (u) => u.property_id === p.id && u.status !== "inactive",
        );
        return {
          ...p,
          unitCount: units.length,
          occupied: units.filter((u) => u.is_occupied).length,
        };
      });
  }, [properties.data, search]);
  const pager = usePagination(rows, 12);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Propriétés"
        subtitle="Vos immeubles, maisons et terrains, avec leurs logements."
        right={
          <button
            className={BUTTON_CLASS}
            disabled={!canWrite}
            title={canWrite ? undefined : "Espace en lecture seule"}
            onClick={() => setOpen(true)}
          >
            Ajouter une propriété
          </button>
        }
      />
      <div className="relative max-w-sm">
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-faint"
          aria-hidden="true"
        />
        <input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Rechercher (nom, adresse, ville)…"
          aria-label="Rechercher une propriété"
          className="h-10 w-full rounded-lg border border-input bg-card pl-9 pr-3 text-[14px]"
        />
      </div>
      {properties.isPending ? <LoadingBlock /> : null}
      {properties.error ? <ErrorBlock message={properties.error.message} /> : null}
      {properties.data ? (
        pager.pageItems.length === 0 ? (
          <EmptyState
            icon={Building2}
            title={search ? "Aucun résultat" : "Ajoutez votre première propriété"}
            description={
              search
                ? "Essayez un autre nom, quartier ou ville."
                : "Un immeuble, une maison, une concession ou un local : vous y ajouterez ensuite les logements, les locataires et les photos."
            }
            action={
              !search && canWrite ? (
                <button className={BUTTON_CLASS} onClick={() => setOpen(true)}>
                  Ajouter une propriété
                </button>
              ) : undefined
            }
          />
        ) : (
          <>
            <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {pager.pageItems.map((p) => {
                const cover = properties.data.covers.get(p.id);
                const TypeIcon = TYPE_ICONS[p.property_type] ?? Building2;
                const place = [p.neighborhood, p.city].filter(Boolean).join(", ");
                return (
                  <li key={p.id}>
                    <Link
                      to="/proprietes/$propertyId"
                      params={{ propertyId: p.id }}
                      className="group block overflow-hidden rounded-xl border border-border bg-card shadow-card transition-shadow hover:shadow-pop"
                    >
                      <div className="relative aspect-[16/9] overflow-hidden bg-secondary">
                        {cover ? (
                          <img
                            src={cover}
                            alt={`Photo de ${p.name}`}
                            loading="lazy"
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-primary/40">
                            <TypeIcon className="h-14 w-14" aria-hidden="true" strokeWidth={1.25} />
                          </div>
                        )}
                        <span className="absolute left-3 top-3 rounded-full bg-card/95 px-2.5 py-0.5 text-[12px] font-medium text-foreground shadow-card">
                          {labelOf(PROPERTY_TYPES, p.property_type)}
                        </span>
                        {p.status === "archived" ? (
                          <span className="absolute right-3 top-3">
                            <Tag>Archivée</Tag>
                          </span>
                        ) : null}
                      </div>
                      <div className="space-y-3 p-4">
                        <div>
                          <h2 className="truncate text-[16px] font-bold tracking-tight">{p.name}</h2>
                          <p className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                            {[p.address, place].filter(Boolean).join(" · ") || "Adresse non renseignée"}
                          </p>
                        </div>
                        {p.unitCount === 0 ? (
                          <p className="text-[13px] text-muted-foreground">Aucun logement pour l'instant</p>
                        ) : (
                          <div>
                            <div className="mb-1.5 flex items-center justify-between text-[12px]">
                              <span className="num font-medium">
                                {p.occupied} / {p.unitCount} logement(s) occupé(s)
                              </span>
                              <span className="num text-muted-foreground">
                                {Math.round((p.occupied / p.unitCount) * 100)} %
                              </span>
                            </div>
                            <ProgressBar
                              value={p.occupied}
                              max={p.unitCount}
                              label={`Occupation : ${p.occupied} sur ${p.unitCount}`}
                              className="h-1.5"
                            />
                          </div>
                        )}
                      </div>
                    </Link>
                  </li>
                );
              })}
            </ul>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-muted-foreground">
              <span>{pager.totalItems} propriété(s)</span>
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
        open={open}
        onOpenChange={setOpen}
        title="Nouvelle propriété"
        onSubmit={(f) => create.mutate(f)}
        busy={create.isPending}
      >
        <TextField label="Nom *" name="name" required maxLength={200} wide />
        <SelectField
          label="Type *"
          name="property_type"
          options={PROPERTY_TYPES}
          defaultValue="building"
        />
        <TextField label="Ville" name="city" maxLength={200} />
        <TextField label="Quartier" name="neighborhood" maxLength={200} />
        <TextField label="Adresse" name="address" maxLength={300} />
        <TextField label="Description" name="description" maxLength={2000} wide />
      </FormDialog>
    </div>
  );
}
