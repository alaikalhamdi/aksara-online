import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarClock,
  Footprints,
  MessageCircle,
  Users,
} from "lucide-react";
import { AdminLogList } from "@/components/admin/admin-log-list";
import {
  AnalyticsHeader,
  EmptyRow,
  LoanBadge,
  MoreLink,
  PageFallback,
  Panel,
  StatCard,
  formatDeltaText,
  withRange,
} from "@/components/admin/analytics-ui";
import { TrendChart } from "@/components/admin/charts";
import { getDashboardData, parseDashboardRange } from "@/lib/admin-analytics";
import { requirePengurus } from "@/lib/admin-auth";
import { buildLoanWhatsappUrl, formatShortWibDate } from "@/lib/loans-types";

export const metadata: Metadata = { title: "Admin Pengurus" };

const TITLE = "Ringkasan Perpustakaan";

export default function Page({ searchParams }: PageProps<"/admin">) {
  return (
    <Suspense fallback={<PageFallback title={TITLE} />}>
      <DashboardContent searchParams={searchParams} />
    </Suspense>
  );
}

function AlertBox({
  tone,
  title,
  body,
  href,
  action,
}: {
  tone: "err" | "warn";
  title: string;
  body: string;
  href: string;
  action: string;
}) {
  const toneClass =
    tone === "err"
      ? "border-err-line bg-err-bg text-err"
      : "border-warn bg-warn-bg text-warn";
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-lg border-2 px-4 py-3 text-sm ${toneClass}`}
    >
      <div className="flex items-start gap-2.5">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-xs">{body}</p>
        </div>
      </div>
      <Link href={href} className="btn-secondary admin-btn admin-btn-sm shrink-0">
        {action}
      </Link>
    </div>
  );
}

async function DashboardContent({
  searchParams,
}: Pick<PageProps<"/admin">, "searchParams">) {
  await requirePengurus();
  const params = await searchParams;
  const range = parseDashboardRange(params.range);
  const data = await getDashboardData(range);
  const { alerts, visits, loans, shifts, residents } = data;

  const hasAlerts =
    alerts.activePengurusCount < 2 ||
    alerts.unlinkedPengurusCount > 0 ||
    alerts.overdueLoansCount > 0;

  const periodSuffix = range === "1d" ? "hari ini" : data.rangeLabel;

  return (
    <div className="space-y-6">
      <AnalyticsHeader
        title={TITLE}
        todayWib={data.todayWib}
        rangeLabel={data.rangeLabel}
        range={range}
        basePath="/admin"
      />

      {hasAlerts && (
        <section aria-label="Perlu perhatian" className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
          {alerts.overdueLoansCount > 0 && (
            <AlertBox
              tone="err"
              title={`${alerts.overdueLoansCount} buku terlambat`}
              body="Segera ingatkan peminjam."
              href={withRange("/admin/logbook", range)}
              action="Lihat"
            />
          )}
          {alerts.activePengurusCount < 2 && (
            <AlertBox
              tone="warn"
              title={`Baru ${alerts.activePengurusCount} pengurus aktif`}
              body="Tambah minimal 1 lagi agar tidak terkunci."
              href="/admin/anggota"
              action="Kelola"
            />
          )}
          {alerts.unlinkedPengurusCount > 0 && (
            <AlertBox
              tone="warn"
              title={`${alerts.unlinkedPengurusCount} pengurus belum punya akun`}
              body="Aktifkan email & sandi sementara."
              href="/admin/anggota"
              action="Aktifkan"
            />
          )}
        </section>
      )}

      <section
        aria-label="Indikator utama"
        className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard
          label={`Kunjungan (${periodSuffix})`}
          value={visits.inPeriod}
          icon={Footprints}
          more={<MoreLink href={withRange("/admin/kunjungan", range)} />}
        >
          {range !== "1d" && (
            <>
              Hari ini: <strong className="tabular-nums text-ink">{visits.today}</strong> ·{" "}
            </>
          )}
          {formatDeltaText(visits.inPeriod, visits.previousPeriod)}
        </StatCard>

        <StatCard
          label="Buku sedang dipinjam"
          value={loans.openCount}
          icon={BookOpenCheck}
          more={<MoreLink href={withRange("/admin/logbook", range)} />}
        >
          {loans.overdueCount > 0 ? (
            <span className="font-semibold text-err">{loans.overdueCount} terlambat</span>
          ) : (
            <span className="text-ok">Semua tepat waktu</span>
          )}{" "}
          · Dipinjam {periodSuffix}:{" "}
          <strong className="tabular-nums text-ink">{loans.inPeriod}</strong>
        </StatCard>

        <StatCard
          label={`Absen jaga (${periodSuffix})`}
          value={shifts.inPeriod}
          icon={CalendarClock}
          more={<MoreLink href={withRange("/admin/absensi", range)} />}
        >
          {shifts.membersOnDuty} dari {shifts.activeMembersCount} anggota sudah jaga
        </StatCard>

        <StatCard
          label="Penghuni aktif"
          value={residents.activeCount}
          icon={Users}
          more={<MoreLink href="/admin/penghuni" />}
        >
          {residents.movedOutCount} pascahuni ({residents.keepsAccessCount} akses tetap) ·{" "}
          {residents.activeStaffCount} pegawai
        </StatCard>
      </section>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="xl:col-span-8">
          <TrendChart
            title="Tren kunjungan & peminjaman"
            subtitle={`Aktivitas perpustakaan, ${data.rangeLabel}`}
            data={data.trend}
            height={240}
            series={[
              { key: "kunjungan", name: "Kunjungan", color: "plum" },
              { key: "peminjaman", name: "Peminjaman", color: "ochre" },
            ]}
          />
        </div>

        <Panel
          title="Sorotan periode"
          subtitle="Yang paling sering muncul"
          className="xl:col-span-4"
        >
          <dl className="divide-y divide-line-soft text-sm">
            <div className="px-5 py-3">
              <dt className="text-xs text-ink-muted">Tujuan kunjungan teratas</dt>
              <dd className="font-semibold text-ink">
                {visits.topPurpose
                  ? `${visits.topPurpose.label} (${visits.topPurpose.count})`
                  : "Belum ada data"}
              </dd>
            </div>
            <div className="px-5 py-3">
              <dt className="text-xs text-ink-muted">Kampus paling aktif</dt>
              <dd className="font-semibold text-ink">
                {visits.topCampus
                  ? `${visits.topCampus.kampus} (${visits.topCampus.kunjungan} kunjungan)`
                  : "Belum ada data"}
              </dd>
            </div>
            <div className="px-5 py-3">
              <dt className="text-xs text-ink-muted">Kategori buku terpopuler</dt>
              <dd className="font-semibold text-ink">
                {loans.topDewey
                  ? `${loans.topDewey.codeLabel} · ${loans.topDewey.category} (${loans.topDewey.count})`
                  : "Belum ada data"}
              </dd>
            </div>
          </dl>
          <div className="mt-auto flex flex-wrap gap-2 border-t border-line-soft px-5 py-4">
            <MoreLink href={withRange("/admin/kunjungan", range)} label="Kunjungan" />
            <MoreLink href={withRange("/admin/logbook", range)} label="Peminjaman" />
          </div>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel
          title="Pinjaman paling mendesak"
          subtitle="Buku dengan jatuh tempo terdekat"
          action={<MoreLink href={withRange("/admin/logbook", range)} />}
          className="xl:col-span-7"
        >
          {loans.urgent.length === 0 ? (
            <EmptyRow>Tidak ada buku yang sedang dipinjam.</EmptyRow>
          ) : (
            <ul className="divide-y divide-line-soft">
              {loans.urgent.map((loan) => (
                <li
                  key={loan.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-ink">{loan.title}</p>
                    <p className="text-xs text-ink-muted">
                      {loan.borrowerName} · jatuh tempo{" "}
                      <span className="tabular-nums">{formatShortWibDate(loan.dueOn)}</span>
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {loan.isOverdue && loan.borrowerWhatsapp && (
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
                        className="btn-secondary admin-btn admin-btn-sm"
                      >
                        <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                        WhatsApp
                      </a>
                    )}
                    <LoanBadge isOverdue={loan.isOverdue} daysOverdue={loan.daysOverdue} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Aktivitas admin terbaru"
          subtitle="Perubahan terakhir di panel pengurus"
          action={<MoreLink href="/admin/aktivitas" />}
          className="xl:col-span-5"
        >
          <AdminLogList items={data.recentLogs} />
        </Panel>
      </div>
    </div>
  );
}
