import { formToObject, maintenanceSchema, parseOrThrow } from "@/lib/validation";

/** Lit et valide le formulaire d'une demande de maintenance, et le met au format de la table. */
export function maintenanceRowFromForm(form: FormData) {
  const v = parseOrThrow(maintenanceSchema, formToObject(form));
  return {
    title: v.title,
    property_id: v.property_id,
    unit_id: v.unit_id ? v.unit_id : null,
    priority: v.priority,
    status: v.status,
    description: v.description ? v.description : null,
  };
}
