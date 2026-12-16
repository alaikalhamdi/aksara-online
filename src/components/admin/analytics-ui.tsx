import Link from "next/link";
import type { ComponentType, ReactNode } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { DASHBOARD_RANGES, type DashboardRange } from "@/lib/admin-analytics";
import { formatWibDateLabel } from "@/lib/shifts";

/** Adds the selected range to a link so detail pages open on the same period. */
export function withRange(href: string, range: DashboardRange): string {
  return `${href}?range=${range}`;
}

export function formatDeltaText(current: number, previous: number | null): string {
  if (previous === null) return "Total sepanjang waktu";
  if (previous === 0) {
    return current === 0
      ? "Sama dengan periode sebelumnya"
      : `+${current} dibanding periode sebelumnya`;
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  return `${pct > 0 ? "+" : ""}${pct}% vs periode sebelumnya`;
}

export function AnalyticsHeader({
  title,
  todayWib,
  rangeLabel,
  range,
  basePath,
  back,
}: {
  title: string;
  todayWib: string;
  rangeLabel: string;
  range: DashboardRange;
  basePath: string;
  /** Shows a "Ringkasan" button back to the dashboard. */
  back?: boolean;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line-soft pb-4">
      <div>
        {back && (
          <Link
            href={withRange("/admin", range)}
            className="btn-quiet admin-btn admin-btn-sm mb-3"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Ringkasan
          </Link>
        )}
        <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-ink-muted">
          {formatWibDateLabel(todayWib)} · Periode:{" "}
          <strong className="text-ink">{rangeLabel}</strong>
        </p>
      </div>

      <nav
        aria-label="Rentang waktu"
        className="inline-flex flex-wrap gap-1 rounded-lg border border-line-soft bg-card p-1"
      >
        {DASHBOARD_RANGES.map((opt) => {
          const active = opt.id === range;
          return (
            <Link
              key={opt.id}
              href={withRange(basePath, opt.id)}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "admin-btn admin-btn-sm bg-plum text-paper"
                  : "admin-btn admin-btn-sm text-ink-muted hover:bg-paper/70 hover:text-ink"
              }
            >
              {opt.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

/** The "Lebih lanjut →" button that opens a section's detail page. */
export function MoreLink({
  href,
  label = "Lebih lanjut",
}: {
  href: string;
  label?: string;
}) {
  return (
    <Link href={href} className="btn-secondary admin-btn admin-btn-sm shrink-0">
      {label}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

export function StatCard({
  label,
  value,
  icon: Icon,
  children,
  more,
}: {
  label: string;
  value: number | string;
  icon: ComponentType<{ className?: string }>;
  children?: ReactNode;
  more?: ReactNode;
}) {
  return (
    <div className="card flex flex-col p-5">
      <div className="flex items-center justify-between text-ink-muted">
        <span className="text-sm font-medium">{label}</span>
        <Icon className="h-4 w-4 text-plum" aria-hidden="true" />
      </div>
      <p className="mt-2 font-serif text-3xl font-bold tabular-nums text-ink">{value}</p>
      {children && <p className="mt-1 text-xs text-ink-muted">{children}</p>}
      {more && <div className="mt-auto pt-4">{more}</div>}
    </div>
  );
}

/** A titled card for tables and lists. */
export function Panel({
  title,
  subtitle,
  action,
  className = "",
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={`card flex flex-col ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line-soft px-5 py-4">
        <div>
          <h2 className="font-serif text-base font-bold text-ink">{title}</h2>
          {subtitle && <p className="text-xs text-ink-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function EmptyRow({ children }: { children: ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-ink-muted">{children}</p>;
}

/** Stacked bar with a legend: shares of a whole, no chart library needed. */
export function ProportionBar({
  items,
  unit,
}: {
  items: readonly { key: string; label: string; count: number; color: string }[];
  unit: string;
}) {
  const total = items.reduce((sum, s) => sum + s.count, 0);
  return (
    <div>
      <p className="mb-2 text-right text-xs tabular-nums text-ink-muted">
        {total} {unit}
      </p>
      {total > 0 ? (
        <div className="flex h-3 w-full overflow-hidden rounded-full bg-paper">
          {items.map((s) =>
            s.count === 0 ? null : (
              <div
                key={s.key}
                style={{ width: `${(s.count / total) * 100}%`, backgroundColor: s.color }}
                title={`${s.label}: ${s.count}`}
              />
            ),
          )}
        </div>
      ) : (
        <p className="text-xs text-ink-muted">Belum ada data pada periode ini.</p>
      )}
      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
        {items.map((s) => (
          <li key={s.key} className="inline-flex items-center gap-1.5">
            <span
              className="inline-block h-2.5 w-2.5 rounded-xs"
              style={{ backgroundColor: s.color }}
              aria-hidden="true"
            />
            {s.label}: <strong className="tabular-nums text-ink">{s.count}</strong>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function LoanBadge({
  isOverdue,
  daysOverdue,
}: {
  isOverdue: boolean;
  daysOverdue: number;
}) {
  return isOverdue ? (
    <span className="inline-block rounded-md border border-err-line bg-err-bg px-2 py-0.5 text-xs font-semibold text-err">
      Terlambat {daysOverdue} hr
    </span>
  ) : (
    <span className="inline-block rounded-md border border-ok-line bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok">
      Dipinjam
    </span>
  );
}

export function PageFallback({ title }: { title: string }) {
  return (
    <div className="space-y-4">
      <h1 className="font-serif text-2xl font-bold text-ink sm:text-3xl">{title}</h1>
      <p className="text-sm text-ink-muted">Memuat data…</p>
    </div>
  );
}
