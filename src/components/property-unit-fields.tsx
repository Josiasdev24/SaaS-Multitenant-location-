import { useState } from "react";

import { SelectField } from "@/components/form-dialog";
import { useRefData } from "@/lib/ref-data";

/** Choix optionnel d'une propriété puis d'un de ses logements (champs property_id et unit_id). */
export function PropertyUnitFields({
  propertyId,
  unitId,
  requireProperty = false,
}: {
  propertyId?: string | null | undefined;
  unitId?: string | null | undefined;
  /** Propriété obligatoire (ex. demande de maintenance) au lieu d'optionnelle. */
  requireProperty?: boolean;
}) {
  const ref = useRefData();
  const [property, setProperty] = useState(propertyId ?? "");
  const units = (ref.data?.units ?? []).filter((u) => u.property_id === property);
  return (
    <>
      <SelectField
        label={requireProperty ? "Propriété *" : "Propriété"}
        name="property_id"
        required={requireProperty}
        placeholder={requireProperty ? "Choisir…" : "— Aucune —"}
        value={property}
        onChange={(e) => setProperty(e.target.value)}
        options={(ref.data?.properties ?? []).map((p) => ({ value: p.id, label: p.name }))}
      />
      <SelectField
        key={property}
        label="Logement"
        name="unit_id"
        placeholder="— Toute la propriété —"
        defaultValue={unitId && units.some((u) => u.id === unitId) ? unitId : ""}
        disabled={!property}
        options={units.map((u) => ({ value: u.id, label: u.unit_number }))}
      />
    </>
  );
}
