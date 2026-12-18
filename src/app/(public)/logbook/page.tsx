import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PetugasBanner, PetugasGatePrompt } from "@/components/petugas-gate";
import {
  MIN_QUERY_LENGTH,
  describePerson,
  getPerson,
  searchPeople,
  toNameKey,
} from "@/lib/people";
import { getPetugasSession } from "@/lib/petugas";
import { getWibParts } from "@/lib/shifts";
import {
  getBorrowerOpenLoanSummary,
  listOpenLoans,
  listRecentReturnedLoans,
} from "@/lib/loans";
import {
  EXTEND_DAYS,
  LOAN_BORROWER_KINDS,
  LOAN_DAYS,
  type LoanRecord,
  addCalendarDays,
  buildLoanWhatsappUrl,
  deriveLoanStatus,
  filterLoans,
  formatShortWibDate,
  getDeweyCategory,
} from "@/lib/loans-types";
import { formatWhatsappDisplay } from "@/lib/roster";
import { LoanCardActions } from "./loan-card-actions";
import { LoanForm } from "./loan-form";

export const metadata: Metadata = { title: "Logbook Peminjaman" };

type LogbookTab = "dipinjam" | "catat" | "riwayat";

function parseTab(raw: unknown): LogbookTab {
  if (raw === "catat") return "catat";
  if (raw === "riwayat") return "riwayat";
  return "dipinjam";
}

export default function Page({ searchParams }: PageProps<"/logbook">) {
  return (
    <>
      <h1 className="page-title">Logbook Peminjaman</h1>
      <Suspense fallback={<p>Memuat…</p>}>
        <LogbookContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function LogbookContent({
  searchParams,
}: Pick<PageProps<"/logbook">, "searchParams">) {
  const session = await getPetugasSession();
  if (session.status !== "ready") {
    return <PetugasGatePrompt session={session} returnTo="/logbook" />;
  }

  const params = await searchParams;
  const tab = parseTab(params.tab);
  const query = typeof params.q === "string" ? params.q.slice(0, 100) : "";
  const cari = typeof params.cari === "string" ? params.cari.slice(0, 100) : "";
  const peminjamId = typeof params.peminjam === "string" ? params.peminjam : "";

  const todayWib = getWibParts().date;
  const openLoans = await listOpenLoans();

  const tabs: { id: LogbookTab; label: string; href: string }[] = [
    {
      id: "dipinjam",
      label: `Sedang dipinjam (${openLoans.length})`,
      href: "/logbook",
    },
    { id: "catat", label: "Catat pinjam", href: "/logbook?tab=catat" },
    { id: "riwayat", label: "Riwayat", href: "/logbook?tab=riwayat" },
  ];

  return (
    <>
      <PetugasBanner member={session.member} returnTo="/logbook" />

      <nav aria-label="Bagian logbook" className="mb-6 flex flex-wrap gap-2">
        {tabs.map((t) => {
          const active = tab === t.id;
          return (
            <Link
              key={t.id}
              href={t.href}
              aria-current={active ? "page" : undefined}
              className={
                active
                  ? "btn-primary btn-sm"
                  : "btn-secondary btn-sm"
              }
            >
              {t.label}
            </Link>
          );
        })}
      </nav>

      {tab === "dipinjam" && (
        <OpenLoansTab openLoans={openLoans} query={query} todayWib={todayWib} />
      )}
      {tab === "catat" && (
        <RecordLoanTab
          cari={cari}
          peminjamId={peminjamId}
          todayWib={todayWib}
        />
      )}
      {tab === "riwayat" && (
        <HistoryTab query={query} todayWib={todayWib} />
      )}
    </>
  );
}

function FilterForm({
  tab,
  query,
  resetHref,
}: {
  tab: "dipinjam" | "riwayat";
  query: string;
  resetHref: string;
}) {
  return (
    <form action="/logbook" method="get" role="search" className="mb-4">
      {tab !== "dipinjam" && <input type="hidden" name="tab" value={tab} />}
      <label htmlFor="q" className="mb-1 block font-semibold">
        Cari peminjam atau buku
      </label>
      <div className="flex gap-2">
        <input
          id="q"
          name="q"
          type="search"
          defaultValue={query}
          autoComplete="off"
          placeholder="Nama peminjam, judul, atau no. panggil"
          className="min-w-0 flex-1 rounded-lg border border-line px-3"
        />
        <button
          type="submit"
          className="btn-primary"
        >
          Cari
        </button>
      </div>
      {query && (
        <p className="mt-2 text-sm">
          <Link href={resetHref} className="btn-quiet btn-sm">
            Reset pencarian
          </Link>
        </p>
      )}
    </form>
  );
}

function OpenLoansTab({
  openLoans,
  query,
  todayWib,
}: {
  openLoans: LoanRecord[];
  query: string;
  todayWib: string;
}) {
  if (openLoans.length === 0) {
    return (
      <div className="card space-y-3 p-4">
        <p>Belum ada buku yang sedang dipinjam.</p>
        <p>
          <Link
            href="/logbook?tab=catat"
            className="btn-primary"
          >
            Catat peminjaman pertama
          </Link>
        </p>
      </div>
    );
  }

  const overdueCount = openLoans.filter(
    (l) => deriveLoanStatus(l, todayWib).status === "terlambat",
  ).length;
  const filtered = filterLoans(openLoans, query);

  return (
    <section aria-labelledby="heading-dipinjam">
      <h2 id="heading-dipinjam" className="sr-only">
        Daftar buku sedang dipinjam
      </h2>

      <p className="mb-4 text-sm text-ink-muted">
        {openLoans.length} buku sedang dipinjam
        {overdueCount > 0 && (
          <>
            {" · "}
            <strong className="font-semibold text-err">
              {overdueCount} terlambat
            </strong>
          </>
        )}
      </p>

      <FilterForm tab="dipinjam" query={query} resetHref="/logbook" />

      {filtered.length === 0 ? (
        <p role="status" className="card p-4">
          Tidak ada peminjaman yang cocok dengan &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul className="space-y-3">
          {filtered.map((loan) => {
            const status = deriveLoanStatus(loan, todayWib);
            const isOverdue = status.status === "terlambat";
            const category = getDeweyCategory(loan.dewey_class);
            const nextDueLabel = formatShortWibDate(
              addCalendarDays(loan.due_on, EXTEND_DAYS),
            );

            return (
              <li
                key={loan.id}
                className={
                  isOverdue
                    ? "rounded-lg border-2 border-err-line bg-err-bg/40 p-4"
                    : "card p-4"
                }
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    className={
                      isOverdue
                        ? "inline-block rounded-lg bg-err-line px-2 py-0.5 text-xs font-semibold text-paper"
                        : "inline-block rounded-lg bg-line-soft px-2 py-0.5 text-xs font-semibold text-ink"
                    }
                  >
                    {isOverdue
                      ? `Terlambat · ${status.daysOverdue} hari`
                      : status.label}
                  </span>
                  <span className="text-sm text-ink-muted">
                    {loan.call_number}
                    {category ? ` · ${category}` : ""}
                  </span>
                </div>

                <p className="text-lg font-semibold">{loan.title}</p>
                <p className="mt-1">
                  {loan.borrower.full_name}{" "}
                  <span className="text-sm text-ink-muted">
                    ({describePerson(loan.borrower)})
                  </span>
                </p>

                <p className="mt-1 text-sm text-ink-muted">
                  Pinjam {formatShortWibDate(loan.borrowed_on)} · Jatuh tempo{" "}
                  <strong
                    className={
                      isOverdue ? "font-semibold text-err" : "font-semibold"
                    }
                  >
                    {formatShortWibDate(loan.due_on)}
                  </strong>
                  {loan.extended_at && " (diperpanjang)"}
                </p>
                <p className="text-sm text-ink-muted">
                  Petugas: {loan.lent_by_name}
                </p>
                {loan.note && (
                  <p className="mt-1 text-sm text-ink-muted">
                    Catatan: {loan.note}
                  </p>
                )}

                {loan.borrower.whatsapp ? (
                  <p className="mt-2">
                    <a
                      href={buildLoanWhatsappUrl({
                        whatsapp: loan.borrower.whatsapp,
                        borrowerName: loan.borrower.full_name,
                        bookTitle: loan.title,
                        dueOnLabel: formatShortWibDate(loan.due_on),
                        daysOverdue: status.daysOverdue,
                      })}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={isOverdue ? "btn-secondary btn-sm" : "btn-quiet btn-sm"}
                    >
                      {isOverdue ? "Hubungi via WhatsApp" : "WhatsApp"} ·{" "}
                      {formatWhatsappDisplay(loan.borrower.whatsapp)}
                    </a>
                  </p>
                ) : isOverdue ? (
                  <p className="mt-2 text-xs text-ink-muted">
                    Nomor WhatsApp belum tercatat (lengkapi di panel admin).
                  </p>
                ) : null}

                <LoanCardActions
                  loanId={loan.id}
                  alreadyExtended={loan.extended_at !== null}
                  nextDueLabel={nextDueLabel}
                />
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

async function RecordLoanTab({
  cari,
  peminjamId,
  todayWib,
}: {
  cari: string;
  peminjamId: string;
  todayWib: string;
}) {
  const borrower = peminjamId
    ? await getPerson(peminjamId, LOAN_BORROWER_KINDS)
    : null;
  const pickInvalid = Boolean(peminjamId) && !borrower;

  if (borrower) {
    const summary = await getBorrowerOpenLoanSummary(borrower.id, todayWib);
    const defaultDueLabel = formatShortWibDate(
      addCalendarDays(todayWib, LOAN_DAYS),
    );

    return (
      <section aria-labelledby="heading-catat" className="space-y-6">
        <h2 id="heading-catat" className="sr-only">
          Catat peminjaman buku
        </h2>

        <div className="card p-4">
          <p className="text-sm text-ink-muted">Peminjam</p>
          <p className="text-lg font-semibold">{borrower.full_name}</p>
          <p className="text-ink-muted">{describePerson(borrower)}</p>
          {summary.openCount > 0 && (
            <p
              className={
                summary.overdueCount > 0
                  ? "mt-2 text-sm font-semibold text-err"
                  : "mt-2 text-sm text-ink-muted"
              }
            >
              Saat ini meminjam {summary.openCount} buku
              {summary.overdueCount > 0
                ? ` (${summary.overdueCount} terlambat)`
                : ""}
              .
            </p>
          )}
          <p className="mt-2">
            <Link
              href="/logbook?tab=catat"
              className="btn-quiet btn-sm"
            >
              Ganti peminjam
            </Link>
          </p>
        </div>

        <LoanForm
          personId={borrower.id}
          defaultDueLabel={defaultDueLabel}
        />
      </section>
    );
  }

  const tooShort = cari !== "" && toNameKey(cari).length < MIN_QUERY_LENGTH;
  const results =
    cari && !tooShort ? await searchPeople(cari, LOAN_BORROWER_KINDS) : [];

  return (
    <section aria-labelledby="heading-cari-peminjam">
      <h2 id="heading-cari-peminjam" className="mb-3 font-semibold">
        Cari nama peminjam
      </h2>

      {pickInvalid && (
        <p
          role="alert"
          className="mb-4 rounded-lg border-2 border-err-line bg-err-bg p-3 text-err"
        >
          Peminjam tidak ditemukan atau tidak lagi memiliki akses. Cari lagi.
        </p>
      )}

      <form action="/logbook" method="get" role="search" className="mb-6">
        <input type="hidden" name="tab" value="catat" />
        <label htmlFor="cari" className="mb-1 block font-semibold">
          Nama penghuni atau pegawai
        </label>
        <div className="flex gap-2">
          <input
            id="cari"
            name="cari"
            type="search"
            defaultValue={cari}
            required
            minLength={MIN_QUERY_LENGTH}
            autoComplete="off"
            autoCapitalize="words"
            enterKeyHint="search"
            aria-describedby="cari-hint"
            className="min-w-0 flex-1 rounded-lg border border-line px-3"
          />
          <button
            type="submit"
            className="btn-primary"
          >
            Cari
          </button>
        </div>
        <p id="cari-hint" className="mt-1 text-sm text-ink-muted">
          Minimal {MIN_QUERY_LENGTH} huruf.
        </p>
      </form>

      {tooShort && (
        <p role="status">Ketik minimal {MIN_QUERY_LENGTH} huruf.</p>
      )}

      {cari && !tooShort && results.length === 0 && (
        <p role="status">
          Nama tidak ditemukan. Coba ejaan lain atau sebagian nama saja.
        </p>
      )}

      {results.length > 0 && (
        <section aria-labelledby="hasil-peminjam">
          <h3 id="hasil-peminjam" className="mb-2 font-semibold">
            Pilih peminjam
          </h3>
          <ul className="space-y-2">
            {results.map((r) => (
              <li key={r.id}>
                <Link
                  href={`/logbook?tab=catat&peminjam=${r.id}`}
                  className="block rounded-lg border border-line bg-card px-3 py-2 transition-colors hover:border-plum hover:bg-plum-tint"
                >
                  <span className="block font-semibold">{r.full_name}</span>
                  <span className="block text-sm text-ink-muted">
                    {describePerson(r)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-ink-muted">
            Tidak ada di daftar? Perjelas nama lalu cari lagi.
          </p>
        </section>
      )}
    </section>
  );
}

async function HistoryTab({
  query,
  todayWib,
}: {
  query: string;
  todayWib: string;
}) {
  const returnedLoans = await listRecentReturnedLoans(30);
  const filtered = filterLoans(returnedLoans, query);

  if (returnedLoans.length === 0) {
    return (
      <p className="card p-4">
        Belum ada riwayat pengembalian.
      </p>
    );
  }

  return (
    <section aria-labelledby="heading-riwayat">
      <h2 id="heading-riwayat" className="sr-only">
        Riwayat pengembalian terbaru
      </h2>

      <FilterForm
        tab="riwayat"
        query={query}
        resetHref="/logbook?tab=riwayat"
      />

      {filtered.length === 0 ? (
        <p role="status" className="card p-4">
          Tidak ada riwayat yang cocok dengan &ldquo;{query}&rdquo;.
        </p>
      ) : (
        <ul className="space-y-3">
          {filtered.map((loan) => {
            const status = deriveLoanStatus(loan, todayWib);
            const lateReturn = status.status === "dikembalikan_telat";
            const category = getDeweyCategory(loan.dewey_class);

            return (
              <li
                key={loan.id}
                className="card p-4"
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <span
                    className={
                      lateReturn
                        ? "inline-block rounded-lg border border-err-line bg-err-bg px-2 py-0.5 text-xs font-semibold text-err"
                        : "inline-block rounded-lg border border-ok-line bg-ok-bg px-2 py-0.5 text-xs font-semibold text-ok"
                    }
                  >
                    {lateReturn
                      ? `Dikembalikan telat · ${status.daysOverdue} hari`
                      : status.label}
                  </span>
                  <span className="text-sm text-ink-muted">
                    {loan.call_number}
                    {category ? ` · ${category}` : ""}
                  </span>
                </div>

                <p className="font-semibold">{loan.title}</p>
                <p className="mt-1">
                  {loan.borrower.full_name}{" "}
                  <span className="text-sm text-ink-muted">
                    ({describePerson(loan.borrower)})
                  </span>
                </p>

                <p className="mt-1 text-sm text-ink-muted">
                  Pinjam {formatShortWibDate(loan.borrowed_on)} · Jatuh tempo{" "}
                  {formatShortWibDate(loan.due_on)} · Kembali{" "}
                  <strong className="font-semibold text-ink">
                    {loan.returned_on
                      ? formatShortWibDate(loan.returned_on)
                      : "-"}
                  </strong>
                </p>
                <p className="text-sm text-ink-muted">
                  Dipinjamkan: {loan.lent_by_name}
                  {loan.received_by_name
                    ? ` · Diterima: ${loan.received_by_name}`
                    : ""}
                </p>
                {loan.note && (
                  <p className="mt-1 text-sm text-ink-muted">
                    Catatan: {loan.note}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
