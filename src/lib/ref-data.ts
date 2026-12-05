import { useQuery } from "@tanstack/react-query";

import { supabase } from "@/integrations/supabase/client";
import { throwIfError } from "@/lib/db-errors";
import { REF_DATA_KEY } from "@/lib/query-keys";

/** Locataires, logements et propriétés, pour afficher des noms à la place des identifiants. */
export function useRefData() {
  const q = useQuery({
    queryKey: REF_DATA_KEY,
    queryFn: async () => {
      const [t, u, p] = await Promise.all([
        supabase.from("tenants").select("id, full_name").order("full_name"),
        supabase.from("units").select("id, unit_number, property_id, status").order("unit_number"),
        supabase.from("properties").select("id, name").order("name"),
      ]);
      throwIfError(t.error);
      throwIfError(u.error);
      throwIfError(p.error);
      return { tenants: t.data ?? [], units: u.data ?? [], properties: p.data ?? [] };
    },
  });
  const data = q.data;
  return {
    ...q,
    tenantName: (id: string | null | undefined) =>
      data?.tenants.find((t) => t.id === id)?.full_name ?? "—",
    propertyName: (id: string | null | undefined) =>
      data?.properties.find((p) => p.id === id)?.name ?? "—",
    unitLabel: (id: string | null | undefined) => {
      const u = data?.units.find((x) => x.id === id);
      if (!u) return "—";
      return `${data?.properties.find((p) => p.id === u.property_id)?.name ?? "?"} — ${u.unit_number}`;
    },
  };
}
