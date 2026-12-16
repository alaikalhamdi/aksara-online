import type { Metadata } from "next";
import { Suspense } from "react";
import { CalendarDays, Footprints, UserRound } from "lucide-react";
import {
  AnalyticsHeader,
  EmptyRow,
  PageFallback,
  Panel,
  StatCard,
  formatDeltaText,
} from "@/components/admin/analytics-ui";
import { CampusChart, RankBarChart, TrendChart } from "@/components/admin/charts";
import { getVisitsPageData, parseDashboardRange } from "@/lib/admin-analytics";
import { requirePengurus } from "@/lib/admin-auth";
import { formatShortWibDate } from "@/lib/loans-types";
import { formatWibTime, getWibParts } from "@/lib/shifts";

export const metadata: Metadata = { title: "Kunjungan" };

const TITLE = "Kunjungan Perpustakaan";

export default function Page({ searchParams }: PageProps<"/admin/kunjungan">) {
  return (
    <Suspense fallback={<PageFallback title={TITLE} />}>
      <VisitsContent searchParams={searchParams} />
    </Suspense>
  );
}

async function VisitsContent({
  searchParams,
}: Pick<PageProps<"/admin/kunjungan">, "searchParams">) {
  await requirePengurus();
  const range = parseDashboardRange((await searchParams).range);
  const data = await getVisitsPageData(range);

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title={TITLE}
        todayWib={data.todayWib}
        rangeLabel={data.rangeLabel}
        range={range}
        basePath="/admin/kunjungan"
        back
      />

      <section aria-label="Indikator kunjungan" className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard label="Kunjungan" value={data.inPeriod} icon={Footprints}>
          {formatDeltaText(data.inPeriod, data.previousPeriod)}
        </StatCard>
        <StatCard label="Pengunjung berbeda" value={data.uniqueVisitors} icon={UserRound}>
          Penghuni yang datang minimal sekali
        </StatCard>
        <StatCard label="Kunjungan hari ini" value={data.today} icon={CalendarDays}>
          Dihitung dari form absen pengunjung
        </StatCard>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TrendChart
            title="Tren kunjungan"
            subtitle={range === "1d" ? "Per jam, hari ini (WIB)" : `Kunjungan, ${data.rangeLabel}`}
            data={data.trend}
            series={[{ key: "kunjungan", name: "Kunjungan", color: "plum" }]}
          />
        </div>
        <div className="xl:col-span-4">
          <RankBarChart
            title="Tujuan kunjungan"
            subtitle="Satu kunjungan bisa punya beberapa tujuan"
            data={data.purposes}
            valueName="Jumlah"
            emptyMessage="Belum ada data tujuan kunjungan pada periode ini."
          />
        </div>
      </div>

      <CampusChart data={data.campuses} />

      <Panel
        title="Kunjungan terbaru"
        subtitle={`Maksimal 25 kunjungan terakhir, ${data.rangeLabel}`}
      >
        {data.recent.length === 0 ? (
          <EmptyRow>Belum ada kunjungan pada periode ini.</EmptyRow>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Waktu</th>
                  <th>Pengunjung</th>
                  <th>Tujuan</th>
                </tr>
              </thead>
              <tbody>
                {data.recent.map((v) => (
                  <tr key={v.id}>
                    <td className="whitespace-nowrap tabular-nums text-ink">
                      {formatShortWibDate(getWibParts(new Date(v.at)).date)},{" "}
                      {formatWibTime(v.at)}
                    </td>
                    <td>
                      <p className="font-medium text-ink">{v.name}</p>
                      <p className="text-xs text-ink-muted">{v.meta}</p>
                    </td>
                    <td className="text-ink">{v.purposes}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  );
}
