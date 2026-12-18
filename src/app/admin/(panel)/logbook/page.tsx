import type { Metadata } from "next";
import { Suspense } from "react";
import { AlertTriangle, BookOpenCheck, BookPlus, MessageCircle, Undo2 } from "lucide-react";
import {
  AnalyticsHeader,
  EmptyRow,
  LoanBadge,
  PageFallback,
  Panel,
  ProportionBar,
  StatCard,
  formatDeltaText,
} from "@/components/admin/analytics-ui";
import { CHART_COLORS } from "@/components/admin/chart-colors";
import { RankBarChart, TrendChart } from "@/components/admin/charts";
import { getLoansPageData, parseDashboardRange } from "@/lib/admin-analytics";
import { requirePengurus } from "@/lib/admin-auth";
import { buildLoanWhatsappUrl, formatShortWibDate } from "@/lib/loans-types";

export const metadata: Metadata = { title: "Logbook Peminjaman" };

const TITLE = "Logbook Peminjaman";

const STATUS_COLORS: Readonly<Record<string, string>> = {
  dipinjam: CHART_COLORS.plum,
  terlambat: CHART_COLORS.err,
  selesai: CHART_COLORS.ok,
  dikembalikan_telat: CHART_COLORS.ochre,
};

export default function Page({ searchParams }: PageProps<"/admin/logbook">) {
  return (
    <Suspense fallback={<PageFallback title={TITLE} />}>
      <LoansContent searchParams={searchParams} />
    </Suspense>
  );
}

async function LoansContent({
  searchParams,
}: Pick<PageProps<"/admin/logbook">, "searchParams">) {
  await requirePengurus();
  const range = parseDashboardRange((await searchParams).range);
  const data = await getLoansPageData(range);

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title={TITLE}
        todayWib={data.todayWib}
        rangeLabel={data.rangeLabel}
        range={range}
        basePath="/admin/logbook"
        back
      />

      <section
        aria-label="Indikator peminjaman"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard label="Sedang dipinjam" value={data.openCount} icon={BookOpenCheck}>
          Semua pinjaman yang belum kembali
        </StatCard>
        <StatCard label="Terlambat" value={data.overdueCount} icon={AlertTriangle}>
          {data.overdueCount > 0 ? (
            <span className="font-semibold text-err">Perlu diingatkan</span>
          ) : (
            <span className="text-ok">Semua tepat waktu</span>
          )}
        </StatCard>
        <StatCard label="Dipinjam pada periode" value={data.inPeriod} icon={BookPlus}>
          {formatDeltaText(data.inPeriod, data.previousPeriod)}
        </StatCard>
        <StatCard label="Dikembalikan pada periode" value={data.returnedInPeriod} icon={Undo2}>
          Dihitung dari tanggal kembali
        </StatCard>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-7">
          <TrendChart
            title="Tren peminjaman"
            subtitle={range === "1d" ? "Per jam, hari ini (WIB)" : `Buku dipinjam, ${data.rangeLabel}`}
            data={data.trend}
            series={[{ key: "peminjaman", name: "Peminjaman", color: "ochre" }]}
          />
        </div>
        <div className="xl:col-span-5">
          <RankBarChart
            title="Peminjaman per kategori Dewey"
            subtitle="Dari 3 digit pertama nomor panggil"
            data={data.dewey.map((d) => ({
              label: `${d.codeLabel} · ${d.category}`,
              count: d.count,
            }))}
            valueName="Buku dipinjam"
            color="ochre"
            labelWidth={175}
            emptyMessage="Belum ada buku dipinjam pada periode ini."
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel
          title="Status peminjaman"
          subtitle="Pinjaman yang dimulai pada periode ini"
          className="xl:col-span-7"
        >
          <div className="px-5 py-4">
            <ProportionBar
              unit="transaksi"
              items={data.statuses.map((s) => ({
                key: s.status,
                label: s.label,
                count: s.count,
                color: STATUS_COLORS[s.status] ?? CHART_COLORS.plum,
              }))}
            />
          </div>
        </Panel>

        <Panel
          title="Peminjam teraktif"
          subtitle="Paling banyak meminjam pada periode ini"
          className="xl:col-span-5"
        >
          {data.topBorrowers.length === 0 ? (
            <EmptyRow>Belum ada peminjam pada periode ini.</EmptyRow>
          ) : (
            <ol className="divide-y divide-line-soft">
              {data.topBorrowers.map((b, i) => (
                <li key={`${b.name}-${i}`} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink">{b.name}</p>
                    <p className="text-xs text-ink-muted">{b.meta}</p>
                  </div>
                  <span className="shrink-0 font-semibold tabular-nums text-ink">{b.count} buku</span>
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </div>

      <Panel
        title="Semua pinjaman aktif"
        subtitle="Diurutkan dari jatuh tempo terdekat; yang terlambat di atas"
      >
        {data.openLoans.length === 0 ? (
          <EmptyRow>Tidak ada buku yang sedang dipinjam.</EmptyRow>
        ) : (
          <div className="overflow-x-auto">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Buku &amp; No. Panggil</th>
                  <th>Peminjam</th>
                  <th>Dipinjam</th>
                  <th>Jatuh tempo</th>
                  <th>Status</th>
                  <th>Kontak</th>
                </tr>
              </thead>
              <tbody>
                {data.openLoans.map((loan) => (
                  <tr key={loan.id}>
                    <td>
                      <p className="font-semibold text-ink">{loan.title}</p>
                      <p className="font-mono text-xs text-ink-muted">{loan.callNumber}</p>
                    </td>
                    <td>
                      <p className="font-medium text-ink">{loan.borrowerName}</p>
                      <p className="text-xs text-ink-muted">{loan.borrowerMeta}</p>
                    </td>
                    <td className="whitespace-nowrap tabular-nums text-ink">
                      {formatShortWibDate(loan.borrowedOn)}
                    </td>
                    <td className="whitespace-nowrap tabular-nums text-ink">
                      {formatShortWibDate(loan.dueOn)}
                      {loan.extended && (
                        <span className="block text-xs text-ink-muted">Diperpanjang</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap">
                      <LoanBadge isOverdue={loan.isOverdue} daysOverdue={loan.daysOverdue} />
                    </td>
                    <td className="whitespace-nowrap">
                      {loan.borrowerWhatsapp ? (
                        <a
                          href={buildLoanWhatsappUrl({
                            whatsapp: loan.borrowerWhatsapp,
                            borrowerName: loan.borrowerName,
                            bookTitle: loan.title,
                            dueOnLabel: formatShortWibDate(loan.dueOn),
                            daysOverdue: loan.daysOverdue,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={
                            loan.isOverdue
                              ? "btn-primary admin-btn admin-btn-sm"
                              : "btn-secondary admin-btn admin-btn-sm"
                          }
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          WhatsApp
                        </a>
                      ) : (
                        <span className="text-xs text-ink-muted">Belum ada</span>
                      )}
                    </td>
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
