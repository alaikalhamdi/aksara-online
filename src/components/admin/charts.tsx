"use client";

import type { ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { CampusStat, TrendRow } from "@/lib/admin-analytics";
import { CHART_COLORS, type ChartColor } from "@/components/admin/chart-colors";


export function ChartCard({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="card flex h-full flex-col p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="font-serif text-base font-bold text-ink">{title}</h2>
          <p className="text-xs text-ink-muted">{subtitle}</p>
        </div>
        {action}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </section>
  );
}

function EmptyChart({ message, height }: { message: string; height: number }) {
  return (
    <div
      className="flex items-center justify-center rounded-lg border border-dashed border-line-soft bg-paper/45 px-4 text-center text-sm text-ink-muted"
      style={{ height }}
    >
      {message}
    </div>
  );
}

type TooltipPayloadItem = { name?: string; value?: number | string; color?: string };

function WarmTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-lg border border-line bg-card px-3 py-2 text-xs shadow-md">
      {label && <p className="mb-1 font-semibold text-ink">{label}</p>}
      <ul className="space-y-0.5">
        {payload.map((entry, idx) => (
          <li key={idx} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-ink-muted">
              <span
                className="inline-block h-2.5 w-2.5 rounded-xs"
                style={{ backgroundColor: entry.color ?? CHART_COLORS.plum }}
              />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-ink">{entry.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

const axisTick = { fill: CHART_COLORS.inkMuted, fontSize: 11 };

export function TrendChart({
  title,
  subtitle,
  data,
  series,
  action,
  height = 260,
}: {
  title: string;
  subtitle: string;
  data: TrendRow[];
  series: readonly { key: string; name: string; color: ChartColor }[];
  action?: ReactNode;
  height?: number;
}) {
  const hasAny = data.some((d) => series.some((s) => Number(d[s.key]) > 0));

  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      action={
        <div className="flex flex-wrap items-center gap-3">
          {series.length > 1 && (
            <div className="flex items-center gap-4 text-xs text-ink-muted">
              {series.map((s) => (
                <span key={s.key} className="flex items-center gap-1.5">
                  <span
                    className="inline-block h-2.5 w-2.5 rounded-xs"
                    style={{ backgroundColor: CHART_COLORS[s.color] }}
                  />
                  {s.name}
                </span>
              ))}
            </div>
          )}
          {action}
        </div>
      }
    >
      {!hasAny ? (
        <EmptyChart message="Belum ada data pada rentang waktu ini." height={height} />
      ) : (
        <div className="w-full min-w-0" style={{ height }}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <AreaChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
              <defs>
                {series.map((s) => (
                  <linearGradient key={s.key} id={`fill-${s.key}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={CHART_COLORS[s.color]} stopOpacity={0.26} />
                    <stop offset="95%" stopColor={CHART_COLORS[s.color]} stopOpacity={0.02} />
                  </linearGradient>
                ))}
              </defs>
              <CartesianGrid stroke={CHART_COLORS.lineSoft} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={axisTick}
                tickLine={false}
                axisLine={{ stroke: CHART_COLORS.lineSoft }}
                minTickGap={20}
              />
              <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
              <Tooltip content={<WarmTooltip />} />
              {series.map((s) => (
                <Area
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={CHART_COLORS[s.color]}
                  strokeWidth={2}
                  fill={`url(#fill-${s.key})`}
                />
              ))}
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

/** Horizontal bars for a ranked list of labels. */
export function RankBarChart({
  title,
  subtitle,
  data,
  valueName,
  color = "plum",
  labelWidth = 108,
  emptyMessage,
}: {
  title: string;
  subtitle: string;
  data: readonly { label: string; count: number }[];
  valueName: string;
  color?: ChartColor;
  labelWidth?: number;
  emptyMessage: string;
}) {
  const hasAny = data.some((d) => d.count > 0);
  const height = Math.max(160, data.length * 44);

  return (
    <ChartCard title={title} subtitle={subtitle}>
      {!hasAny ? (
        <EmptyChart message={emptyMessage} height={200} />
      ) : (
        <div className="w-full min-w-0" style={{ height }}>
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={[...data]}
              layout="vertical"
              margin={{ top: 4, right: 16, left: 4, bottom: 0 }}
            >
              <CartesianGrid stroke={CHART_COLORS.lineSoft} strokeDasharray="3 3" horizontal={false} />
              <XAxis
                type="number"
                allowDecimals={false}
                tick={axisTick}
                tickLine={false}
                axisLine={{ stroke: CHART_COLORS.lineSoft }}
              />
              <YAxis
                type="category"
                dataKey="label"
                width={labelWidth}
                tick={{ fill: CHART_COLORS.ink, fontSize: 12 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip content={<WarmTooltip />} />
              <Bar
                dataKey="count"
                name={valueName}
                fill={CHART_COLORS[color]}
                radius={[0, 6, 6, 0]}
                barSize={22}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}

export function CampusChart({ data }: { data: CampusStat[] }) {
  return (
    <ChartCard
      title="Penghuni & kunjungan per kampus"
      subtitle="Penghuni aktif serta kunjungan pada periode terpilih"
      action={
        <div className="flex items-center gap-4 text-xs text-ink-muted">
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-ochre" />
            Penghuni aktif
          </span>
          <span className="flex items-center gap-1.5">
            <span className="inline-block h-2.5 w-2.5 rounded-xs bg-plum" />
            Kunjungan
          </span>
        </div>
      }
    >
      {data.length === 0 ? (
        <EmptyChart message="Belum ada data kampus penghuni." height={240} />
      ) : (
        <div className="h-[260px] w-full min-w-0">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart data={data} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
              <CartesianGrid stroke={CHART_COLORS.lineSoft} strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="kampus"
                tick={{ fill: CHART_COLORS.ink, fontSize: 11 }}
                tickLine={false}
                axisLine={{ stroke: CHART_COLORS.lineSoft }}
              />
              <YAxis allowDecimals={false} tick={axisTick} tickLine={false} axisLine={false} />
              <Tooltip content={<WarmTooltip />} />
              <Bar
                dataKey="penghuniAktif"
                name="Penghuni aktif"
                fill={CHART_COLORS.ochre}
                radius={[4, 4, 0, 0]}
                barSize={18}
              />
              <Bar
                dataKey="kunjungan"
                name="Kunjungan"
                fill={CHART_COLORS.plum}
                radius={[4, 4, 0, 0]}
                barSize={18}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      )}
    </ChartCard>
  );
}
