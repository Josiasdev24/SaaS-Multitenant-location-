import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut, Menu, ShieldCheck, X } from "lucide-react";

import { supabase } from "@/integrations/supabase/client";
import { NAV_FOOTER, NAV_GROUPS, type NavItem } from "@/lib/nav";
import { ROLE_LABELS } from "@/lib/roles";
import { STATE_LABELS } from "@/lib/subscription";
import { Avatar, Tag } from "@/components/kit";
import { Logo } from "@/components/logo";
import { ChangePasswordButton } from "@/components/change-password-button";
import { PrintButton, PrintLetterhead, PrintStyles } from "@/components/print-chrome";
import { NotificationsBell } from "@/components/notifications-bell";
import { SubscriptionBanner } from "@/components/subscription-banner";
import type { CurrentUser, SubscriptionState } from "@/lib/session";
import { cn } from "@/lib/utils";

const STATE_TONE: Record<SubscriptionState, "ok" | "partial" | "late"> = {
  active: "ok",
  grace: "partial",
  pending: "partial",
  expired: "late",
  suspended: "late",
};

export function AppShell({ user, children }: { user: CurrentUser; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Échap ferme le tiroir du menu (mobile).
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  const isActive = (to: string) => (to === "/" ? pathname === "/" : pathname.startsWith(to));

  function NavLink({ item }: { item: NavItem }) {
    const active = isActive(item.to);
    const Icon = item.icon;
    return (
      <Link
        to={item.to}
        onClick={() => setOpen(false)}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] transition-colors",
          active
            ? "bg-secondary font-semibold text-secondary-foreground"
            : "font-medium text-muted-foreground hover:bg-muted hover:text-foreground",
        )}
      >
        <Icon
          aria-hidden="true"
          className={cn(
            "h-[18px] w-[18px] shrink-0 transition-colors",
            active ? "text-primary" : "text-faint group-hover:text-foreground",
          )}
        />
        {item.label}
      </Link>
    );
  }

  const sub = user.subscription;
  const daysLeft = sub?.days_left ?? null;

  const sidebar = (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-4 pb-4 pt-5">
        <Logo
          className="h-10 w-10"
          initialsClassName="text-[13px]"
          name={user.organization?.name ?? null}
          logoPath={user.organization?.logo_url ?? null}
        />
        <div className="min-w-0">
          <div className="truncate text-[14px] font-bold leading-tight text-foreground">
            {user.organization?.name ?? "Mon espace"}
          </div>
          <div className="text-[12px] text-muted-foreground">Gestion locative</div>
        </div>
      </div>

      <nav aria-label="Navigation principale" className="flex-1 space-y-5 overflow-y-auto px-3 py-2">
        {NAV_GROUPS.map((group, i) => (
          <div key={group.title ?? i}>
            {group.title ? (
              <div className="mb-1.5 px-3 text-[12px] font-semibold tracking-wide text-faint">
                {group.title}
              </div>
            ) : null}
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavLink key={item.to} item={item} />
              ))}
            </div>
          </div>
        ))}
        <div className="space-y-3 border-t border-border pt-3">
        {sub ? (
          <Link
            to="/abonnement"
            onClick={() => setOpen(false)}
            className="block rounded-xl border border-border bg-muted/60 p-3 transition-colors hover:bg-muted"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[12px] font-semibold text-muted-foreground">Abonnement</span>
              <Tag tone={STATE_TONE[sub.state]}>{STATE_LABELS[sub.state]}</Tag>
            </div>
            {daysLeft !== null && (sub.state === "active" || sub.state === "grace") ? (
              <div className="mt-2 text-[13px] text-foreground">
                <span className="num font-bold">{Math.max(daysLeft, 0)}</span>{" "}
                {Math.abs(daysLeft) > 1 ? "jours restants" : "jour restant"}
              </div>
            ) : null}
          </Link>
        ) : null}

        <div className="space-y-0.5">
          {NAV_FOOTER.map((item) => (
            <NavLink key={item.to} item={item} />
          ))}
          {user.isSuperAdmin ? (
            <Link
              to="/plateforme"
              onClick={() => setOpen(false)}
              className="group flex items-center gap-3 rounded-lg px-3 py-2 text-[14px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ShieldCheck
                aria-hidden="true"
                className="h-[18px] w-[18px] shrink-0 text-faint group-hover:text-foreground"
              />
              Espace plateforme
            </Link>
          ) : null}
        </div>

        <ChangePasswordButton className="w-full px-2 text-left text-[12px] text-muted-foreground underline underline-offset-2 hover:text-foreground" />
        </div>
      </nav>
      <div className="border-t border-border p-3">
        <div className="flex items-center gap-3 rounded-lg px-2 py-1.5">
          <Avatar name={user.fullName} className="h-9 w-9" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-semibold text-foreground">
              {user.fullName}
            </span>
            <span className="block truncate text-[12px] text-muted-foreground">
              {ROLE_LABELS.owner}
            </span>
          </span>
          <button
            type="button"
            onClick={signOut}
            aria-label="Se déconnecter"
            title="Se déconnecter"
            className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      <PrintStyles />
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-card lg:block print:hidden">
        {sidebar}
      </aside>

      {open ? (
        <div className="fixed inset-0 z-40 lg:hidden print:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            className="absolute inset-0 bg-foreground/40"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-y-0 left-0 w-72 max-w-[85vw] border-r border-border bg-card shadow-pop">
            <button
              type="button"
              aria-label="Fermer"
              onClick={() => setOpen(false)}
              className="absolute right-2 top-3 rounded-lg p-2 text-muted-foreground hover:bg-muted"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
            {sidebar}
          </div>
        </div>
      ) : null}

      <div className="lg:pl-64 print:pl-0">
        <header className="sticky top-0 z-20 flex h-14 items-center gap-2 border-b border-border bg-background/85 px-4 backdrop-blur md:px-6 print:hidden">
          <button
            type="button"
            aria-label="Ouvrir le menu"
            onClick={() => setOpen(true)}
            className="-ml-2 rounded-lg p-2 text-muted-foreground hover:bg-muted lg:hidden"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <span className="truncate text-[14px] font-bold lg:hidden">
            {user.organization?.name ?? "Mon espace"}
          </span>
          <NotificationsBell />
          <PrintButton />
        </header>
        <main className="mx-auto max-w-[1240px] space-y-6 px-4 py-6 md:space-y-8 md:px-6 md:py-8">
          <PrintLetterhead userName={user.fullName} />
          <SubscriptionBanner user={user} />
          {children}
        </main>
      </div>
    </div>
  );
}
