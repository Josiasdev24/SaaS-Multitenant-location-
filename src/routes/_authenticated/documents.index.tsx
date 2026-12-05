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
  Td,
  Th,
} from "@/components/kit";
import { FormDialog, SelectField, TextField } from "@/components/form-dialog";
import { PropertyUnitFields } from "@/components/property-unit-fields";
import { throwIfError } from "@/lib/db-errors";
import { dateFr } from "@/lib/format";
import { DOCUMENT_TYPES, labelOf } from "@/lib/labels";
import { usePagination } from "@/lib/pagination";
import { DOCUMENTS_KEY } from "@/lib/query-keys";
import { useRefData } from "@/lib/ref-data";
import { useCurrentUser } from "@/lib/session";
import { documentSchema, formToObject, parseOrThrow } from "@/lib/validation";

export const Route = createFileRoute("/_authenticated/documents/")({
  head: () => ({ meta: [{ title: "Documents" }] }),
  component: DocumentsPage,
});

const MAX_BYTES = 10 * 1024 * 1024;
const ALLOWED = ["application/pdf", "image/jpeg", "image/png", "image/webp"];

function safeName(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "_")
    .slice(-80);
}

function DocumentsPage() {
  const { data: user } = useCurrentUser();
  const canWrite = user?.canWrite ?? false;
  const orgId = user?.organization?.id ?? "";
  const queryClient = useQueryClient();
  const ref = useRefData();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");

  const docs = useQuery({
    queryKey: DOCUMENTS_KEY,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("documents")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(1000);
      throwIfError(error);
      return data ?? [];
    },
  });

  const upload = useMutation({
    mutationFn: async (form: FormData) => {
      const file = form.get("file");
      if (!(file instanceof File) || file.size === 0) throw new Error("Choisissez un fichier.");
      if (!ALLOWED.includes(file.type))
        throw new Error("Format non accepté : PDF, JPG, PNG ou WebP seulement.");
      if (file.size > MAX_BYTES) throw new Error("Le fichier dépasse 10 Mo.");
      const v = parseOrThrow(documentSchema, formToObject(form));
      const path = `${orgId}/${crypto.randomUUID()}-${safeName(file.name)}`;
      const up = await supabase.storage
        .from("documents")
        .upload(path, file, { contentType: file.type });
      if (up.error) throw new Error(up.error.message);
      const { error } = await supabase.from("documents").insert({
        title: v.title,
        document_type: v.document_type ? v.document_type : null,
        tenant_id: v.tenant_id ? v.tenant_id : null,
        property_id: v.property_id ? v.property_id : null,
        unit_id: v.property_id && v.unit_id ? v.unit_id : null,
        document_url: path,
      });
      if (error) {
        await supabase.storage.from("documents").remove([path]);
        throwIfError(error);
      }
    },
    onSuccess: () => {
      toast.success("Document ajouté.");
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: DOCUMENTS_KEY });
    },
    onError: (e: Error) => toast.error("Ajout impossible", { description: e.message }),
  });

  const openDoc = useMutation({
    mutationFn: async (path: string) => {
      const { data, error } = await supabase.storage.from("documents").createSignedUrl(path, 120);
      if (error) throw new Error(error.message);
      window.open(data.signedUrl, "_blank", "noopener,noreferrer");
    },
    onError: (e: Error) => toast.error("Ouverture impossible", { description: e.message }),
  });

  const remove = useMutation({
    mutationFn: async (doc: { id: string; document_url: string }) => {
      const { error } = await supabase.from("documents").delete().eq("id", doc.id);
      throwIfError(error);
      const rm = await supabase.storage.from("documents").remove([doc.document_url]);
      if (rm.error)
        throw new Error(
          `Document retiré de la liste, mais le fichier n'a pas pu être effacé : ${rm.error.message}`,
        );
    },
    onSuccess: () => {
      toast.success("Document supprimé.");
      queryClient.invalidateQueries({ queryKey: DOCUMENTS_KEY });
    },
    onError: (e: Error) => {
      toast.error("Suppression incomplète", { description: e.message });
      queryClient.invalidateQueries({ queryKey: DOCUMENTS_KEY });
    },
  });

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (docs.data ?? []).filter((d) => !q || d.title.toLowerCase().includes(q));
  }, [docs.data, search]);
  const pager = usePagination(rows, 25);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        subtitle="Contrats, états des lieux, pièces d'identité… stockés en privé : vous seul y avez accès."
        right={
          <button
            className={BUTTON_CLASS}
            disabled={!canWrite}
            title={canWrite ? undefined : "Espace en lecture seule"}
            onClick={() => setOpen(true)}
          >
            Ajouter un document
          </button>
        }
      />
      <input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Rechercher un titre…"
        className="h-10 w-full max-w-sm rounded-md border border-border bg-card px-3 text-[14px]"
      />
      {docs.isPending ? <LoadingBlock /> : null}
      {docs.error ? <ErrorBlock message={docs.error.message} /> : null}
      {docs.data ? (
        <TableWrap
          minWidth={760}
          footer={
            <>
              <span>{pager.totalItems} document(s)</span>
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
              <Th>Type</Th>
              <Th>Concerne</Th>
              <Th>Ajouté le</Th>
              <Th />
            </tr>
          </thead>
          <tbody>
            {pager.pageItems.length === 0 ? <EmptyRow colSpan={5} label="Aucun document." /> : null}
            {pager.pageItems.map((d) => (
              <tr key={d.id} className="border-t border-border">
                <Td className="font-medium">{d.title}</Td>
                <Td>{labelOf(DOCUMENT_TYPES, d.document_type)}</Td>
                <Td>
                  {[
                    d.tenant_id ? ref.tenantName(d.tenant_id) : null,
                    d.unit_id
                      ? ref.unitLabel(d.unit_id)
                      : d.property_id
                        ? ref.propertyName(d.property_id)
                        : null,
                  ]
                    .filter(Boolean)
                    .join(" · ") || "—"}
                </Td>
                <Td>{dateFr(d.created_at)}</Td>
                <Td className="whitespace-nowrap text-right">
                  <button
                    className="mr-3 text-[12px] text-primary underline"
                    onClick={() => openDoc.mutate(d.document_url)}
                  >
                    Ouvrir
                  </button>
                  <button
                    className="text-[12px] text-late underline disabled:opacity-40"
                    disabled={!canWrite}
                    title={canWrite ? undefined : "Espace en lecture seule"}
                    onClick={() => window.confirm(`Supprimer « ${d.title} » ?`) && remove.mutate(d)}
                  >
                    Supprimer
                  </button>
                </Td>
              </tr>
            ))}
          </tbody>
        </TableWrap>
      ) : null}

      <FormDialog
        key={`d-${open}`}
        open={open}
        onOpenChange={setOpen}
        title="Ajouter un document"
        onSubmit={(f) => upload.mutate(f)}
        busy={upload.isPending}
      >
        <TextField label="Titre *" name="title" required maxLength={200} wide />
        <div className="md:col-span-2">
          <label htmlFor="file" className="label-caps">
            Fichier * (PDF, JPG, PNG, WebP — 10 Mo max)
          </label>
          <input
            id="file"
            name="file"
            type="file"
            required
            accept=".pdf,image/jpeg,image/png,image/webp"
            className="mt-1.5 block w-full text-[13px]"
          />
        </div>
        <SelectField label="Type" name="document_type" options={DOCUMENT_TYPES} placeholder="—" />
        <SelectField
          label="Locataire"
          name="tenant_id"
          options={(ref.data?.tenants ?? []).map((t) => ({ value: t.id, label: t.full_name }))}
          placeholder="—"
        />
        <PropertyUnitFields />
      </FormDialog>
    </div>
  );
}
