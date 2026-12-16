import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarCheck, CalendarClock, UsersRound } from "lucide-react";
import {
  AnalyticsHeader,
  EmptyRow,
  PageFallback,
  Panel,
  ProportionBar,
  StatCard,
  formatDeltaText,
} from "@/components/admin/analytics-ui";
import { CHART_COLORS } from "@/components/admin/chart-colors";
import { TrendChart } from "@/components/admin/charts";
import { getShiftsPageData, parseDashboardRange } from "@/lib/admin-analytics";
import { requirePengurus } from "@/lib/admin-auth";
import { formatShortWibDate } from "@/lib/loans-types";
import { formatWibTime, getWibParts } from "@/lib/shifts";

export const metadata: Metadata = { title: "Absensi Petugas" };

const TITLE = "Absensi Petugas";

const SLOT_COLORS = [CHART_COLORS.plum, CHART_COLORS.ochre, CHART_COLORS.ink];

function formatSubmitted(iso: string): string {
  return `${formatShortWibDate(getWibParts(new Date(iso)).date)}, ${formatWibTime(iso)}`;
}

export default function Page({ searchParams }: PageProps<"/admin/absensi">) {
  return (
    <Suspense fallback={<PageFallback title={TITLE} />}>
      <ShiftsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function ShiftsContent({
  searchParams,
}: Pick<PageProps<"/admin/absensi">, "searchParams">) {
  await requirePengurus();
  const range = parseDashboardRange((await searchParams).range);
  const data = await getShiftsPageData(range);

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title={TITLE}
        todayWib={data.todayWib}
        rangeLabel={data.rangeLabel}
        range={range}
        basePath="/admin/absensi"
        back
      />

      <section aria-label="Indikator absensi" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Absen jaga" value={data.inPeriod} icon={CalendarClock}>
          {formatDeltaText(data.inPeriod, data.previousPeriod)}
        </StatCard>
        <StatCard label="Anggota yang sudah jaga" value={data.membersOnDuty} icon={UsersRound}>
          dari {data.activeMembersCount} anggota aktif ({data.activePengurusCount} pengurus)
        </StatCard>
        <StatCard label="Absen hari ini" value={data.today} icon={CalendarCheck}>
          {data.todayCheckins.length > 0
            ? data.todayCheckins.map((c) => `${c.shiftLabel}: ${c.name}`).join(" · ")
            : "Belum ada yang absen hari ini"}
        </StatCard>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TrendChart
            title="Tren absen jaga"
            subtitle={
              range === "1d" ? "Per jam kirim, hari ini (WIB)" : `Absen per tanggal shift, ${data.rangeLabel}`
            }
            data={data.trend}
            series={[{ key: "absen", name: "Absen jaga", color: "plum" }]}
          />
        </div>
        <Panel title="Per shift" subtitle="Sebaran absen jaga" className="xl:col-span-4">
          <div className="px-5 py-4">
            <ProportionBar
              unit="absen"
              items={data.slots.map((s, i) => ({
                key: String(s.shift),
                label: `${s.label} (${s.hours.replace(" WIB", "")})`,
                count: s.count,
                color: SLOT_COLORS[i] ?? CHART_COLORS.plum,
              }))}
            />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel
          title="Rekap per anggota"
          subtitle="Anggota aktif dan jumlah jaga pada periode ini"
          className="xl:col-span-6"
        >
          {data.members.length === 0 ? (
            <EmptyRow>Belum ada anggota klub aktif.</EmptyRow>
          ) : (
            <div className="max-h-[32rem] overflow-auto">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Anggota</th>
                    <th>Jaga</th>
                    <th>Terakhir</th>
                  </tr>
                </thead>
                <tbody>
                  {data.members.map((m) => (
                    <tr key={m.memberId}>
                      <td>
                        <p className="font-medium text-ink">{m.name}</p>
                        <p className="text-xs capitalize text-ink-muted">{m.role}</p>
                      </td>
                      <td
                        className={`tabular-nums font-semibold ${m.count === 0 ? "text-err" : "text-ink"}`}
                      >
                        {m.count}
                      </td>
                      <td className="whitespace-nowrap tabular-nums text-ink-muted">
                        {m.lastShiftDate ? formatShortWibDate(m.lastShiftDate) : "Belum jaga"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>

        <Panel
          title="Absen terbaru"
          subtitle={`Maksimal 25 absen terakhir, ${data.rangeLabel}`}
          className="xl:col-span-6"
        >
          {data.recent.length === 0 ? (
            <EmptyRow>Belum ada absen jaga pada periode ini.</EmptyRow>
          ) : (
            <div className="max-h-[32rem] overflow-auto">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Shift</th>
                    <th>Petugas</th>
                    <th>Dikirim</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recent.map((c) => (
                    <tr key={c.id}>
                      <td className="whitespace-nowrap text-ink">
                        <p className="font-medium">{c.shiftLabel}</p>
                        <p className="text-xs tabular-nums text-ink-muted">
                          {formatShortWibDate(c.shiftDate)}
                        </p>
                      </td>
                      <td className="font-medium text-ink">{c.name}</td>
                      <td className="whitespace-nowrap tabular-nums text-ink-muted">
                        {formatSubmitted(c.submittedAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
