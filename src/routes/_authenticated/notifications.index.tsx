import { Link, createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";

import { supabase } from "@/integrations/supabase/client";
import { BUTTON_OUTLINE_CLASS, ErrorBlock, LoadingBlock, PageHeader } from "@/components/kit";
import { throwIfError } from "@/lib/db-errors";
import { NOTIFICATION_TYPES, labelOf } from "@/lib/labels";
import { NOTIFICATIONS_KEY } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/notifications/")({
  head: () => ({ meta: [{ title: "Notifications" }] }),
  component: NotificationsPage,
});

function targetOf(type: string): "/loyers" | "/baux" | "/abonnement" | "/maintenance" | null {
  switch (type) {
    case "rent_due":
    case "rent_overdue":
      return "/loyers";
    case "lease_expiring":
      return "/baux";
    case "subscription_expiring":
      return "/abonnement";
    case "maintenance_update":
      return "/maintenance";
    default:
      return null;
  }
}

function NotificationsPage() {
  const queryClient = useQueryClient();
  const list = useQuery({
    queryKey: [...NOTIFICATIONS_KEY, "list"],
    queryFn: async () => {
      const { data, error } = await supabase
        .from("notifications")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(100);
      throwIfError(error);
      return data ?? [];
    },
  });

  const markRead = useMutation({
    mutationFn: async (ids: string[]) => {
      const { error } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .in("id", ids);
      throwIfError(error);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: NOTIFICATIONS_KEY }),
    onError: (e: Error) => toast.error("Opération impossible", { description: e.message }),
  });

  const unreadIds = (list.data ?? []).filter((n) => !n.is_read).map((n) => n.id);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Notifications"
        subtitle="Loyers à venir ou en retard, baux qui se terminent, abonnement."
        right={
          <button
            className={BUTTON_OUTLINE_CLASS}
            disabled={unreadIds.length === 0 || markRead.isPending}
            onClick={() => markRead.mutate(unreadIds)}
          >
            Tout marquer comme lu
          </button>
        }
      />
      {list.isPending ? <LoadingBlock /> : null}
      {list.error ? <ErrorBlock message={list.error.message} /> : null}
      {list.data && list.data.length === 0 ? (
        <p className="text-[13px] text-muted-foreground">Aucune notification.</p>
      ) : null}
      <ul className="divide-y divide-border rounded-lg border border-border bg-card">
        {(list.data ?? []).map((n) => {
          const to = targetOf(n.notification_type);
          return (
            <li
              key={n.id}
              className={cn(
                "flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-[13px]",
                !n.is_read && "bg-muted/50",
              )}
            >
              <div>
                <div className="font-medium">
                  {!n.is_read ? (
                    <span
                      className="mr-2 inline-block h-2 w-2 rounded-full bg-brand-red"
                      aria-label="Non lue"
                    />
                  ) : null}
                  {n.title}
                  <span className="ml-2 text-[11px] font-normal text-faint">
                    {labelOf(NOTIFICATION_TYPES, n.notification_type)}
                  </span>
                </div>
                {n.message ? <div className="text-muted-foreground">{n.message}</div> : null}
              </div>
              <div className="flex items-center gap-3 text-[12px]">
                {to ? (
                  <Link
                    to={to}
                    className="text-primary underline"
                    onClick={() => !n.is_read && markRead.mutate([n.id])}
                  >
                    Ouvrir
                  </Link>
                ) : null}
                {!n.is_read ? (
                  <button className="underline" onClick={() => markRead.mutate([n.id])}>
                    Marquer comme lue
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
