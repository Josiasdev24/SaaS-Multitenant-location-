import { useEffect, useRef, type ReactNode } from "react";
import { Inbox, TriangleAlert, type LucideIcon } from "lucide-react";

import { initials } from "@/lib/format";
import { cn } from "@/lib/utils";

/* ------------------------------------------------------------- structures */

export function PageHeader({
  title,
  subtitle,
  right,
}: {
  title: string;
  subtitle?: string;
  right?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[26px] leading-tight md:text-[30px]">{title}</h1>
        {subtitle ? (
          <p className="mt-1.5 max-w-2xl text-[14px] text-muted-foreground">{subtitle}</p>
        ) : null}
      </div>
      {right ? <div className="flex flex-wrap items-center gap-2">{right}</div> : null}
    </div>
  );
}

export function Section({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-foreground">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("rounded-xl border border-border bg-card p-5 shadow-card", className)}>
      {children}
    </div>
  );
}

/** Pastille ronde portant une icône (tuiles, états vides). */
export function IconChip({
  icon: Icon,
  tone = "primary",
  className,
}: {
  icon: LucideIcon;
  tone?: "primary" | "ok" | "late" | "partial" | "info" | "neutral";
  className?: string;
}) {
  const tones: Record<string, string> = {
    primary: "bg-primary/10 text-primary",
    ok: "bg-ok/10 text-ok",
    late: "bg-late/10 text-late",
    partial: "bg-partial/10 text-partial",
    info: "bg-info/10 text-info",
    neutral: "bg-muted text-muted-foreground",
  };
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
        tones[tone],
        className,
      )}
    >
      <Icon className="h-[18px] w-[18px]" />
    </span>
  );
}

/** Rond avec les initiales d'une personne. */
export function Avatar({ name, className }: { name: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-[11px] font-semibold text-secondary-foreground",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}

/* ------------------------------------------------------------------- KPIs */

export function KpiGrid({ children }: { children: ReactNode }) {
  return (
    <section className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-4">
      {children}
    </section>
  );
}

export function Kpi({
  label,
  value,
  hint,
  span,
  icon,
  tone = "primary",
  children,
}: {
  label: string;
  value?: ReactNode;
  hint?: ReactNode;
  span?: string;
  icon?: LucideIcon;
  tone?: "primary" | "ok" | "late" | "partial" | "info" | "neutral";
  children?: ReactNode;
}) {
  return (
    <div className={cn("rise rounded-xl border border-border bg-card p-4 shadow-card", span)}>
      <div className="flex items-start justify-between gap-2">
        <div className="label-caps">{label}</div>
        {icon ? <IconChip icon={icon} tone={tone} className="-mr-1 -mt-1" /> : null}
      </div>
      {value !== undefined ? <div className="num-display mt-2 text-[26px]">{value}</div> : null}
      {hint ? <div className="mt-1.5 text-[12px] text-muted-foreground">{hint}</div> : null}
      {children}
    </div>
  );
}

export function Meter({ segments }: { segments: { value: number; className: string }[] }) {
  const total = segments.reduce((s, x) => s + x.value, 0) || 1;
  return (
    <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-muted">
      {segments.map((s, i) => (
        <span key={i} className={s.className} style={{ width: `${(s.value / total) * 100}%` }} />
      ))}
    </div>
  );
}

/** Barre de progression accessible (valeur / maximum). */
export function ProgressBar({
  value,
  max,
  label,
  tone = "primary",
  className,
}: {
  value: number;
  max: number;
  label: string;
  tone?: "primary" | "ok" | "late" | "partial";
  className?: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  const bar: Record<string, string> = {
    primary: "bg-primary",
    ok: "bg-ok",
    late: "bg-late",
    partial: "bg-partial",
  };
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(pct)}
      className={cn("h-2 overflow-hidden rounded-full bg-muted", className)}
    >
      <div
        className={cn("h-full rounded-full transition-[width] duration-700 ease-out", bar[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}

/** Anneau (ex. taux d'occupation). Le texte central est fourni par l'appelant. */
export function Donut({
  value,
  max,
  label,
  children,
  size = 128,
}: {
  value: number;
  max: number;
  label: string;
  children?: ReactNode;
  size?: number;
}) {
  const stroke = 12;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
  return (
    <div
      role="img"
      aria-label={label}
      className="relative inline-flex items-center justify-center"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          className="stroke-muted"
        />
        {pct > 0 ? <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${c * pct} ${c}`}
          className="stroke-primary transition-[stroke-dasharray] duration-700 ease-out"
        /> : null}
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children}
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- badges */

export function Tag({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "ok" | "late" | "partial" | "accent" | "info";
}) {
  const tones: Record<string, string> = {
    neutral: "bg-muted text-muted-foreground",
    ok: "bg-ok/10 text-ok",
    late: "bg-late/10 text-late",
    partial: "bg-partial/10 text-partial",
    accent: "bg-primary/10 text-primary",
    info: "bg-info/10 text-info",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[12px] font-medium",
        tones[tone],
      )}
    >
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current" />
      {children}
    </span>
  );
}

/* ----------------------------------------------------------------- tables */

/**
 * Tableau avec défilement horizontal sur grand écran ; sur téléphone, chaque ligne devient une
 * fiche lisible (voir `.responsive-table` dans styles.css). Les libellés des colonnes sont
 * recopiés sur les cellules (data-label) pour s'afficher devant chaque valeur.
 */
export function TableWrap({
  children,
  footer,
  minWidth = 640,
}: {
  children: ReactNode;
  footer?: ReactNode;
  minWidth?: number;
}) {
  const tableRef = useRef<HTMLTableElement>(null);
  useEffect(() => {
    const table = tableRef.current;
    if (!table) return;
    const heads = Array.from(table.querySelectorAll("thead th")).map(
      (h) => h.textContent?.trim() ?? "",
    );
    table.querySelectorAll("tbody tr").forEach((row) => {
      Array.from(row.children).forEach((cell, i) => {
        if (!(cell instanceof HTMLTableCellElement)) return;
        const label = heads[i];
        if (i === 0 || !label || cell.colSpan > 1) cell.removeAttribute("data-label");
        else cell.setAttribute("data-label", label);
      });
    });
  });
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-card">
      <div className="overflow-x-auto">
        <table ref={tableRef} className="responsive-table w-full text-[14px]" style={{ minWidth }}>
          {children}
        </table>
      </div>
      {footer ? (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border px-4 py-3 text-[12px] text-muted-foreground">
          {footer}
        </div>
      ) : null}
    </div>
  );
}

export function Th({ children, className }: { children?: ReactNode; className?: string }) {
  return (
    <th className={cn("px-4 py-3 text-left text-[12px] font-semibold tracking-wide", className)}>
      {children}
    </th>
  );
}

export function Td({ children, className }: { children?: ReactNode; className?: string }) {
  return <td className={cn("px-4 py-3.5 align-middle", className)}>{children}</td>;
}

export function Pagination({
  page,
  totalPages,
  onPageChange,
}: {
  page: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center gap-3">
      <button
        type="button"
        onClick={() => onPageChange(Math.max(1, page - 1))}
        disabled={page <= 1}
        className="h-8 rounded-lg border border-input bg-card px-3 text-[12px] font-medium transition-colors hover:bg-muted disabled:opacity-40"
      >
        Précédent
      </button>
      <span className="num">
        Page {page} / {totalPages}
      </span>
      <button
        type="button"
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
        disabled={page >= totalPages}
        className="h-8 rounded-lg border border-input bg-card px-3 text-[12px] font-medium transition-colors hover:bg-muted disabled:opacity-40"
      >
        Suivant
      </button>
    </div>
  );
}

export function EmptyRow({ colSpan, label }: { colSpan: number; label: string }) {
  return (
    <tr>
      <td colSpan={colSpan} className="px-4 py-12 text-center">
        <div className="sticky left-0 flex w-[calc(100vw-5rem)] max-w-full flex-col items-center gap-3 text-muted-foreground md:mx-auto md:w-full md:max-w-md">
          <IconChip icon={Inbox} tone="neutral" className="h-11 w-11 rounded-full" />
          <span className="text-[14px]">{label}</span>
        </div>
      </td>
    </tr>
  );
}

/* ------------------------------------------------------------------ états */

/** État vide d'une page ou d'une section : icône, message, action éventuelle. */
export function EmptyState({
  icon = Inbox,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-input bg-card px-6 py-12 text-center">
      <IconChip icon={icon} tone="primary" className="h-12 w-12 rounded-full" />
      <p className="text-[15px] font-semibold">{title}</p>
      {description ? <p className="max-w-md text-[14px] text-muted-foreground">{description}</p> : null}
      {action}
    </div>
  );
}

export function LoadingBlock({ label = "Chargement…" }: { label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">{label}</span>
      <div className="skeleton h-24" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <div className="skeleton h-20" />
        <div className="skeleton h-20" />
        <div className="skeleton h-20" />
        <div className="skeleton h-20" />
      </div>
      <div className="skeleton h-40" />
    </div>
  );
}

export function ErrorBlock({ message }: { message?: string }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-xl border border-late/30 bg-late/5 px-4 py-4 text-[14px] text-late"
    >
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <div>
        Impossible de charger ces données.{" "}
        {message ? <span className="text-late/80">{message}</span> : null}
      </div>
    </div>
  );
}

export function NoAccess() {
  return (
    <div className="rounded-xl border border-border bg-card px-4 py-12 text-center shadow-card">
      <p className="text-[15px] font-semibold">Accès non autorisé</p>
      <p className="mt-2 text-[14px] text-muted-foreground">
        Votre rôle ne permet pas de consulter cette section.
      </p>
    </div>
  );
}

/* --------------------------------------------------------------- graphiques */

export function LineChartSimple({
  series,
  labels,
}: {
  series: { points: number[]; className: string; dashed?: boolean }[];
  labels?: string[];
}) {
  const all = series.flatMap((s) => s.points);
  const max = Math.max(1, ...all);
  const w = 320;
  const h = 150;
  const path = (points: number[]) =>
    points
      .map((v, i) => {
        const x = 20 + (i * (w - 40)) / Math.max(points.length - 1, 1);
        const y = 120 - (v / max) * 85;
        return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ");

  return (
    <div>
      <svg viewBox={`0 0 ${w} ${h}`} className="mt-4 h-36 w-full">
        <line
          x1="10"
          y1="120"
          x2="310"
          y2="120"
          stroke="currentColor"
          className="text-border"
          strokeWidth="1"
        />
        <line
          x1="10"
          y1="80"
          x2="310"
          y2="80"
          stroke="currentColor"
          className="text-border/60"
          strokeWidth="1"
        />
        <line
          x1="10"
          y1="40"
          x2="310"
          y2="40"
          stroke="currentColor"
          className="text-border/60"
          strokeWidth="1"
        />
        {series.map((s, i) => (
          <path
            key={i}
            d={path(s.points)}
            fill="none"
            stroke="currentColor"
            className={s.className}
            strokeWidth={s.dashed ? 1.5 : 2}
            strokeDasharray={s.dashed ? "3 3" : undefined}
          />
        ))}
      </svg>
      {labels ? (
        <div className="flex justify-between px-3 text-[10px] text-faint">
          {labels.map((l) => (
            <span key={l}>{l}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function BarChartStacked({
  bars,
  labels,
}: {
  bars: { top: number; bottom: number }[];
  labels?: string[];
}) {
  const max = Math.max(1, ...bars.map((b) => b.top + b.bottom));
  const barW = 26;
  const gap = 20;
  return (
    <div>
      <svg viewBox="0 0 320 150" className="mt-4 h-36 w-full">
        <line
          x1="10"
          y1="120"
          x2="310"
          y2="120"
          stroke="currentColor"
          className="text-border"
          strokeWidth="1"
        />
        {bars.map((b, i) => {
          const x = 24 + i * (barW + gap);
          const hTop = (b.top / max) * 80;
          const hBottom = (b.bottom / max) * 80;
          return (
            <g key={i}>
              <rect
                x={x}
                y={120 - hTop - hBottom}
                width={barW}
                height={Math.max(hTop, 0.5)}
                rx="2"
                fill="currentColor"
                className="text-primary"
              />
              <rect
                x={x}
                y={120 - hBottom}
                width={barW}
                height={Math.max(hBottom, 0.5)}
                rx="2"
                fill="currentColor"
                className="text-late"
              />
            </g>
          );
        })}
      </svg>
      {labels ? (
        <div className="flex justify-between px-3 text-[10px] text-faint">
          {labels.map((l, i) => (
            <span key={`${l}-${i}`}>{l}</span>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export function Legend({
  items,
}: {
  items: { label: string; className: string; line?: boolean }[];
}) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-muted-foreground">
      {items.map((i) => (
        <span key={i.label} className="flex items-center gap-1.5">
          <span className={cn(i.line ? "h-[2px] w-3" : "h-2.5 w-2.5 rounded-sm", i.className)} />
          {i.label}
        </span>
      ))}
    </div>
  );
}

/* ------------------------------------------------------------- formulaires */

export const INPUT_CLASS =
  "mt-1.5 h-10 w-full rounded-lg border border-input bg-card px-3 text-[14px] outline-none transition-shadow placeholder:text-faint focus:border-primary focus:ring-2 focus:ring-ring/30 disabled:opacity-60";
export const BUTTON_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-[14px] font-semibold text-primary-foreground shadow-sm transition-colors hover:bg-primary/90 disabled:opacity-50";
export const BUTTON_OUTLINE_CLASS =
  "inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-input bg-card px-3.5 text-[13px] font-medium transition-colors hover:bg-muted disabled:opacity-50";
export const BUTTON_GHOST_CLASS =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-[13px] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50";
