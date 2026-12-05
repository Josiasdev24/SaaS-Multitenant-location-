import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Bell } from "lucide-react";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { throwIfError } from "@/lib/db-errors";
import { NOTIFICATIONS_KEY } from "@/lib/query-keys";

/**
 * Cloche du menu : à l'ouverture de l'application, demande à la base de mettre à jour l'expiration des baux
 * et de créer les notifications du jour (sans doublon), puis affiche le nombre de non lues.
 */
export function NotificationsBell() {
  const sync = useQuery({
    queryKey: [...NOTIFICATIONS_KEY, "sync"],
    staleTime: 30 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      const { data, error } = await supabase.rpc("refresh_my_notifications");
      throwIfError(error);
      return data ?? 0;
    },
  });

  useEffect(() => {
    if (sync.error) toast.error("Notifications indisponibles", { description: sync.error.message });
  }, [sync.error]);

  const unread = useQuery({
    queryKey: [...NOTIFICATIONS_KEY, "unread", sync.dataUpdatedAt],
    enabled: !sync.isPending,
    queryFn: async () => {
      const { count, error } = await supabase
        .from("notifications")
        .select("id", { count: "exact", head: true })
        .eq("is_read", false);
      throwIfError(error);
      return count ?? 0;
    },
  });

  const n = unread.data ?? 0;
  return (
    <Link
      to="/notifications"
      aria-label={n > 0 ? `${n} notification(s) non lue(s)` : "Notifications"}
      className="relative ml-auto rounded-md p-2 text-muted-foreground hover:bg-muted"
    >
      <Bell className="h-4 w-4" />
      {n > 0 ? (
        <span className="absolute -right-0.5 -top-0.5 min-w-[16px] rounded-full bg-brand-red px-1 text-center text-[10px] font-semibold leading-4 text-white">
          {n > 99 ? "99+" : n}
        </span>
      ) : null}
    </Link>
  );
}
