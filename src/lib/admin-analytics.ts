import "server-only";
import { listRecentAdminLogs, type AdminLogItem } from "@/lib/admin-log";
import {
  DEWEY_CATEGORIES,
  addCalendarDays,
  calendarDaysBetween,
  deriveLoanStatus,
  type LoanStatus,
} from "@/lib/loans-types";
import { memberGreetingName } from "@/lib/petugas-types";
import { PURPOSES, PURPOSE_SHORT_LABELS, type PurposeCode } from "@/lib/purposes";
import { SHIFTS, getWibParts, isShiftNumber } from "@/lib/shifts";
import { createAdminClient } from "@/lib/supabase/admin";

// ---------------------------------------------------------------------------
// Ranges
// ---------------------------------------------------------------------------

export type DashboardRange = "1d" | "7d" | "30d" | "semester" | "all";

export const DASHBOARD_RANGES: readonly {
  id: DashboardRange;
  label: string;
  description: string;
}[] = [
  { id: "1d", label: "1 hari", description: "hari ini" },
  { id: "7d", label: "7 hari", description: "7 hari terakhir" },
  { id: "30d", label: "30 hari", description: "30 hari terakhir" },
  { id: "semester", label: "Semester", description: "180 hari terakhir" },
  { id: "all", label: "Semua", description: "seluruh riwayat" },
];

const RANGE_DAYS: Readonly<Record<Exclude<DashboardRange, "all">, number>> = {
  "1d": 1,
  "7d": 7,
  "30d": 30,
  semester: 180,
};

export function parseDashboardRange(raw: unknown): DashboardRange {
  return DASHBOARD_RANGES.some((r) => r.id === raw)
    ? (raw as DashboardRange)
    : "30d";
}

export type RangeContext = {
  range: DashboardRange;
  rangeLabel: string;
  todayWib: string;
  /** First WIB day of the selected period; null = all history. */
  startDate: string | null;
  /** Equally long period right before it, for comparisons; null for "all". */
  prevStartDate: string | null;
  prevEndDate: string | null;
};

export function getRangeContext(range: DashboardRange): RangeContext {
  const todayWib = getWibParts(new Date()).date;
  const meta = DASHBOARD_RANGES.find((r) => r.id === range) ?? DASHBOARD_RANGES[2];
  if (range === "all") {
    return {
      range,
      rangeLabel: meta.description,
      todayWib,
      startDate: null,
      prevStartDate: null,
      prevEndDate: null,
    };
  }
  const days = RANGE_DAYS[range];
  return {
    range,
    rangeLabel: meta.description,
    todayWib,
    startDate: addCalendarDays(todayWib, -(days - 1)),
    prevStartDate: addCalendarDays(todayWib, -(2 * days - 1)),
    prevEndDate: addCalendarDays(todayWib, -days),
  };
}

function inCurrent(ctx: RangeContext, date: string): boolean {
  return ctx.startDate === null || date >= ctx.startDate;
}

function inPrevious(ctx: RangeContext, date: string): boolean {
  return (
    ctx.prevStartDate !== null &&
    ctx.prevEndDate !== null &&
    date >= ctx.prevStartDate &&
    date <= ctx.prevEndDate
  );
}

// ---------------------------------------------------------------------------
// Trend buckets
// ---------------------------------------------------------------------------

/** One chart bucket: `key`, `label`, plus one count per series name. */
export type TrendRow = {
  key: string;
  label: string;
  [series: string]: string | number;
};

type Stamp = { date: string; hour: number };

function stampOf(isoTimestamp: string): Stamp {
  const { date, hour } = getWibParts(new Date(isoTimestamp));
  return { date, hour };
}

const shortDayFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  day: "numeric",
  month: "short",
});

const monthFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  month: "short",
  year: "2-digit",
});

function formatDayBucketLabel(isoDate: string): string {
  return shortDayFormatter.format(new Date(`${isoDate}T12:00:00+07:00`));
}

function formatMonthBucketLabel(ym: string): string {
  return monthFormatter.format(new Date(`${ym}-15T12:00:00+07:00`));
}

function startOfIsoWeek(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = Sun
  return addCalendarDays(isoDate, day === 0 ? -6 : 1 - day);
}

function addMonthsYm(ym: string, delta: number): string {
  const [y, m] = ym.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}`;
}

/**
 * Buckets stamps (already limited to the current period) per series:
 * hours for "1d", days for 7d/30d, ISO weeks for semester, months for all.
 */
function buildTrend(
  ctx: RangeContext,
  series: Readonly<Record<string, readonly Stamp[]>>,
): TrendRow[] {
  const names = Object.keys(series);
  const rows = new Map<string, TrendRow>();
  const add = (key: string, label: string) => {
    const row: TrendRow = { key, label };
    for (const n of names) row[n] = 0;
    rows.set(key, row);
  };

  let bucketOf: (s: Stamp) => string;

  if (ctx.range === "1d") {
    for (let h = 0; h < 24; h++) add(String(h), `${String(h).padStart(2, "0")}.00`);
    bucketOf = (s) => (s.date === ctx.todayWib ? String(s.hour) : "");
  } else if (ctx.range === "7d" || ctx.range === "30d") {
    const start = ctx.startDate ?? ctx.todayWib;
    const total = calendarDaysBetween(start, ctx.todayWib) + 1;
    for (let i = 0; i < total; i++) {
      const day = addCalendarDays(start, i);
      add(day, formatDayBucketLabel(day));
    }
    bucketOf = (s) => s.date;
  } else if (ctx.range === "semester") {
    const endWeek = startOfIsoWeek(ctx.todayWib);
    for (
      let wk = startOfIsoWeek(ctx.startDate ?? ctx.todayWib);
      wk <= endWeek;
      wk = addCalendarDays(wk, 7)
    ) {
      add(wk, formatDayBucketLabel(wk));
    }
    bucketOf = (s) => startOfIsoWeek(s.date);
  } else {
    const currentYm = ctx.todayWib.slice(0, 7);
    let minYm = addMonthsYm(currentYm, -5);
    for (const stamps of Object.values(series)) {
      for (const s of stamps) {
        const ym = s.date.slice(0, 7);
        if (ym < minYm) minYm = ym;
      }
    }
    for (let ym = minYm; ym <= currentYm; ym = addMonthsYm(ym, 1)) {
      add(ym, formatMonthBucketLabel(ym));
    }
    bucketOf = (s) => s.date.slice(0, 7);
  }

  for (const [name, stamps] of Object.entries(series)) {
    for (const s of stamps) {
      const row = rows.get(bucketOf(s));
      if (row) row[name] = (row[name] as number) + 1;
    }
  }
  return [...rows.values()];
}

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

const PAGE_SIZE = 1000;

/** PostgREST caps responses (1000 rows by default), so page through. */
async function fetchAll<T>(
  label: string,
  page: (
    from: number,
    to: number,
  ) => PromiseLike<{ data: unknown[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await page(from, from + PAGE_SIZE - 1);
    if (error) throw new Error(`${label} lookup failed: ${error.message}`);
    const chunk = (data ?? []) as T[];
    rows.push(...chunk);
    if (chunk.length < PAGE_SIZE) return rows;
  }
}

function firstRel<T>(val: T | T[] | null | undefined): T | null {
  if (!val) return null;
  return Array.isArray(val) ? (val[0] ?? null) : val;
}

type PersonRef = {
  full_name: string;
  nickname: string | null;
  kind: string;
  kampus: string | null;
  angkatan: number | null;
  jabatan: string | null;
  whatsapp?: string | null;
};

function personMeta(p: PersonRef | null): string {
  if (!p) return "-";
  return p.kind === "penghuni"
    ? `${p.kampus ?? "-"} · Akt ${p.angkatan ?? "-"}`
    : (p.jabatan ?? "Pegawai");
}

const PERSON_COLUMNS = "full_name, nickname, kind, kampus, angkatan, jabatan";

type RawVisit = {
  id: number;
  arrived_at: string;
  purposes: string[];
  purpose_other: string | null;
  people: PersonRef | PersonRef[] | null;
};

/** Visits from the start of the comparison period (all when range = all). */
function fetchVisits(ctx: RangeContext): Promise<RawVisit[]> {
  const admin = createAdminClient();
  return fetchAll<RawVisit>("Visits", (from, to) => {
    let q = admin
      .from("visits")
      .select(`id, arrived_at, purposes, purpose_other, people(${PERSON_COLUMNS})`);
    if (ctx.prevStartDate) {
      q = q.gte("arrived_at", `${ctx.prevStartDate}T00:00:00+07:00`);
    }
    return q.order("arrived_at", { ascending: false }).order("id").range(from, to);
  });
}

type RawLoan = {
  id: number;
  call_number: string;
  title: string;
  dewey_class: number;
  borrowed_on: string;
  due_on: string;
  returned_on: string | null;
  extended_at: string | null;
  created_at: string;
  people: PersonRef | PersonRef[] | null;
};

/** All loans: open loans matter whatever the range. */
function fetchLoans(): Promise<RawLoan[]> {
  const admin = createAdminClient();
  return fetchAll<RawLoan>("Loans", (from, to) =>
    admin
      .from("loans")
      .select(
        `id, call_number, title, dewey_class, borrowed_on, due_on, returned_on, extended_at, created_at, people!inner(${PERSON_COLUMNS}, whatsapp)`,
      )
      .order("due_on", { ascending: true })
      .order("id")
      .range(from, to),
  );
}

type RawMemberRef = {
  id: string;
  people: PersonRef | PersonRef[] | null;
};

type RawShift = {
  id: number;
  shift_date: string;
  shift: number;
  submitted_at: string;
  member: RawMemberRef | RawMemberRef[] | null;
};

function fetchShifts(ctx: RangeContext): Promise<RawShift[]> {
  const admin = createAdminClient();
  return fetchAll<RawShift>("Shift check-ins", (from, to) => {
    let q = admin
      .from("shift_checkins")
      .select(
        "id, shift_date, shift, submitted_at, member:club_members!member_id(id, people(full_name, nickname, kind, kampus, angkatan, jabatan))",
      );
    if (ctx.prevStartDate) q = q.gte("shift_date", ctx.prevStartDate);
    return q
      .order("shift_date", { ascending: false })
      .order("shift", { ascending: false })
      .order("id")
      .range(from, to);
  });
}

type RawMember = {
  id: string;
  role: string;
  user_id: string | null;
  people: PersonRef | PersonRef[] | null;
};

async function fetchActiveMembers(): Promise<RawMember[]> {
  const { data, error } = await createAdminClient()
    .from("club_members")
    .select(`id, role, user_id, people(${PERSON_COLUMNS})`)
    .is("ended_on", null);
  if (error) throw new Error(`Club members lookup failed: ${error.message}`);
  return (data ?? []) as RawMember[];
}

type RawPerson = {
  id: string;
  kind: string;
  kampus: string | null;
  moved_out_at: string | null;
  keeps_access: boolean;
};

function fetchPeople(): Promise<RawPerson[]> {
  const admin = createAdminClient();
  return fetchAll<RawPerson>("People", (from, to) =>
    admin
      .from("people")
      .select("id, kind, kampus, moved_out_at, keeps_access")
      .order("id")
      .range(from, to),
  );
}

// ---------------------------------------------------------------------------
// Visits
// ---------------------------------------------------------------------------

export type PurposeStat = { code: PurposeCode; label: string; count: number };

export type CampusStat = {
  kampus: string;
  kunjungan: number;
  penghuniAktif: number;
};

export type RecentVisit = {
  id: number;
  at: string;
  name: string;
  meta: string;
  purposes: string;
};

export type VisitAnalytics = {
  inPeriod: number;
  today: number;
  previousPeriod: number | null;
  uniqueVisitors: number;
  trend: TrendRow[];
  stamps: Stamp[];
  purposes: PurposeStat[];
  visitsByCampus: Map<string, number>;
  recent: RecentVisit[];
};

function analyzeVisits(ctx: RangeContext, visits: RawVisit[]): VisitAnalytics {
  let inPeriod = 0;
  let today = 0;
  let previousPeriod: number | null = ctx.prevStartDate ? 0 : null;
  const visitors = new Set<string>();
  const purposeCounts = new Map<PurposeCode, number>(PURPOSES.map((p) => [p.code, 0]));
  const visitsByCampus = new Map<string, number>();
  const stamps: Stamp[] = [];
  const recent: RecentVisit[] = [];

  // Rows arrive newest first.
  for (const v of visits) {
    const stamp = stampOf(v.arrived_at);
    if (stamp.date === ctx.todayWib) today += 1;
    if (previousPeriod !== null && inPrevious(ctx, stamp.date)) previousPeriod += 1;
    if (!inCurrent(ctx, stamp.date)) continue;

    inPeriod += 1;
    stamps.push(stamp);
    const person = firstRel(v.people);
    visitors.add(person ? `${person.full_name}|${person.angkatan}|${person.kampus}` : String(v.id));
    for (const code of v.purposes) {
      if (code in PURPOSE_SHORT_LABELS) {
        const typed = code as PurposeCode;
        purposeCounts.set(typed, (purposeCounts.get(typed) ?? 0) + 1);
      }
    }
    const campus = person?.kampus?.trim() || "Lainnya";
    visitsByCampus.set(campus, (visitsByCampus.get(campus) ?? 0) + 1);

    if (recent.length < 25) {
      recent.push({
        id: v.id,
        at: v.arrived_at,
        name: person?.full_name ?? "Tidak diketahui",
        meta: personMeta(person),
        purposes: v.purposes
          .map((c) =>
            c === "lainnya" && v.purpose_other
              ? `Lainnya: ${v.purpose_other}`
              : (PURPOSE_SHORT_LABELS[c as PurposeCode] ?? c),
          )
          .join(", "),
      });
    }
  }

  const purposes: PurposeStat[] = PURPOSES.map((p) => ({
    code: p.code,
    label: PURPOSE_SHORT_LABELS[p.code],
    count: purposeCounts.get(p.code) ?? 0,
  })).sort((a, b) => b.count - a.count);

  return {
    inPeriod,
    today,
    previousPeriod,
    uniqueVisitors: visitors.size,
    trend: buildTrend(ctx, { kunjungan: stamps }),
    stamps,
    purposes,
    visitsByCampus,
    recent,
  };
}

function buildCampusStats(
  visitsByCampus: Map<string, number>,
  people: RawPerson[],
): CampusStat[] {
  const residentsByCampus = new Map<string, number>();
  for (const p of people) {
    if (p.kind === "penghuni" && p.moved_out_at === null) {
      const campus = p.kampus?.trim() || "Lainnya";
      residentsByCampus.set(campus, (residentsByCampus.get(campus) ?? 0) + 1);
    }
  }
  return [...new Set([...residentsByCampus.keys(), ...visitsByCampus.keys()])]
    .map((kampus) => ({
      kampus,
      kunjungan: visitsByCampus.get(kampus) ?? 0,
      penghuniAktif: residentsByCampus.get(kampus) ?? 0,
    }))
    .sort((a, b) => b.penghuniAktif - a.penghuniAktif || b.kunjungan - a.kunjungan)
    .slice(0, 8);
}

export type VisitsPageData = RangeContext &
  Omit<VisitAnalytics, "visitsByCampus"> & {
    campuses: CampusStat[];
  };

export async function getVisitsPageData(range: DashboardRange): Promise<VisitsPageData> {
  const ctx = getRangeContext(range);
  const [visits, people] = await Promise.all([fetchVisits(ctx), fetchPeople()]);
  const { visitsByCampus, ...rest } = analyzeVisits(ctx, visits);
  return { ...ctx, ...rest, campuses: buildCampusStats(visitsByCampus, people) };
}

// ---------------------------------------------------------------------------
// Loans
// ---------------------------------------------------------------------------

export type DeweyStat = {
  deweyClass: number;
  codeLabel: string;
  category: string;
  count: number;
};

export type LoanStatusStat = { status: LoanStatus; label: string; count: number };

export type OpenLoan = {
  id: number;
  title: string;
  callNumber: string;
  borrowerName: string;
  borrowerMeta: string;
  borrowerWhatsapp: string | null;
  borrowedOn: string;
  dueOn: string;
  extended: boolean;
  daysOverdue: number;
  isOverdue: boolean;
};

export type BorrowerStat = { name: string; meta: string; count: number };

export type LoanAnalytics = {
  openCount: number;
  overdueCount: number;
  inPeriod: number;
  previousPeriod: number | null;
  returnedInPeriod: number;
  trend: TrendRow[];
  stamps: Stamp[];
  dewey: DeweyStat[];
  statuses: LoanStatusStat[];
  /** Open loans, earliest due first (overdue on top). */
  openLoans: OpenLoan[];
  topBorrowers: BorrowerStat[];
};

function analyzeLoans(ctx: RangeContext, loans: RawLoan[]): LoanAnalytics {
  let openCount = 0;
  let overdueCount = 0;
  let inPeriod = 0;
  let previousPeriod: number | null = ctx.prevStartDate ? 0 : null;
  let returnedInPeriod = 0;
  const deweyCounts = new Map<number, number>();
  const statusCounts: Record<LoanStatus, number> = {
    dipinjam: 0,
    terlambat: 0,
    selesai: 0,
    dikembalikan_telat: 0,
  };
  const borrowers = new Map<string, BorrowerStat>();
  const stamps: Stamp[] = [];
  const openLoans: OpenLoan[] = [];

  // Rows arrive by due date, earliest first.
  for (const l of loans) {
    const derived = deriveLoanStatus(l, ctx.todayWib);
    const person = firstRel(l.people);

    if (l.returned_on === null) {
      openCount += 1;
      if (derived.status === "terlambat") overdueCount += 1;
      openLoans.push({
        id: l.id,
        title: l.title,
        callNumber: l.call_number,
        borrowerName: person?.full_name ?? "Tidak diketahui",
        borrowerMeta: personMeta(person),
        borrowerWhatsapp: person?.whatsapp ?? null,
        borrowedOn: l.borrowed_on,
        dueOn: l.due_on,
        extended: l.extended_at !== null,
        daysOverdue: derived.daysOverdue,
        isOverdue: derived.status === "terlambat",
      });
    } else if (inCurrent(ctx, l.returned_on)) {
      returnedInPeriod += 1;
    }

    if (previousPeriod !== null && inPrevious(ctx, l.borrowed_on)) previousPeriod += 1;
    if (!inCurrent(ctx, l.borrowed_on)) continue;

    inPeriod += 1;
    // borrowed_on is a WIB day; the hour (for the 1-day chart) comes from created_at.
    stamps.push({ date: l.borrowed_on, hour: stampOf(l.created_at).hour });
    deweyCounts.set(l.dewey_class, (deweyCounts.get(l.dewey_class) ?? 0) + 1);
    statusCounts[derived.status] += 1;
    if (person) {
      const key = `${person.full_name}|${person.kind}|${person.angkatan}|${person.kampus}`;
      const stat = borrowers.get(key) ?? {
        name: person.full_name,
        meta: personMeta(person),
        count: 0,
      };
      stat.count += 1;
      borrowers.set(key, stat);
    }
  }

  const dewey: DeweyStat[] = Object.entries(DEWEY_CATEGORIES)
    .map(([cls, category]) => {
      const deweyClass = Number(cls);
      return {
        deweyClass,
        codeLabel: `${deweyClass}xx`,
        category,
        count: deweyCounts.get(deweyClass) ?? 0,
      };
    })
    .filter((d) => d.count > 0)
    .sort((a, b) => b.count - a.count);

  return {
    openCount,
    overdueCount,
    inPeriod,
    previousPeriod,
    returnedInPeriod,
    trend: buildTrend(ctx, { peminjaman: stamps }),
    stamps,
    dewey,
    statuses: [
      { status: "dipinjam", label: "Sedang dipinjam", count: statusCounts.dipinjam },
      { status: "terlambat", label: "Terlambat", count: statusCounts.terlambat },
      { status: "selesai", label: "Selesai tepat waktu", count: statusCounts.selesai },
      {
        status: "dikembalikan_telat",
        label: "Dikembalikan telat",
        count: statusCounts.dikembalikan_telat,
      },
    ],
    openLoans,
    topBorrowers: [...borrowers.values()].sort((a, b) => b.count - a.count).slice(0, 10),
  };
}

export type LoansPageData = RangeContext & LoanAnalytics;

export async function getLoansPageData(range: DashboardRange): Promise<LoansPageData> {
  const ctx = getRangeContext(range);
  return { ...ctx, ...analyzeLoans(ctx, await fetchLoans()) };
}

// ---------------------------------------------------------------------------
// Shift check-ins (absensi petugas)
// ---------------------------------------------------------------------------

export type ShiftSlotStat = { shift: number; label: string; hours: string; count: number };

export type MemberDutyStat = {
  memberId: string;
  name: string;
  role: string;
  count: number;
  lastShiftDate: string | null;
};

export type RecentCheckin = {
  id: number;
  name: string;
  shiftDate: string;
  shiftLabel: string;
  submittedAt: string;
};

export type ShiftAnalytics = {
  inPeriod: number;
  today: number;
  previousPeriod: number | null;
  activeMembersCount: number;
  activePengurusCount: number;
  membersOnDuty: number;
};

export type ShiftsPageData = RangeContext &
  ShiftAnalytics & {
    trend: TrendRow[];
    slots: ShiftSlotStat[];
    todayCheckins: RecentCheckin[];
    members: MemberDutyStat[];
    recent: RecentCheckin[];
  };

function analyzeShifts(
  ctx: RangeContext,
  shifts: RawShift[],
  members: RawMember[],
) {
  let inPeriod = 0;
  let today = 0;
  let previousPeriod: number | null = ctx.prevStartDate ? 0 : null;
  const stamps: Stamp[] = [];
  const slotCounts = new Map<number, number>([
    [1, 0],
    [2, 0],
    [3, 0],
  ]);
  const perMember = new Map<string, { count: number; last: string | null }>();
  const recent: RecentCheckin[] = [];
  const todayCheckins: RecentCheckin[] = [];

  const toCheckin = (s: RawShift): RecentCheckin => {
    const person = firstRel(firstRel(s.member)?.people);
    return {
      id: s.id,
      name: person ? memberGreetingName(person) : "Tidak diketahui",
      shiftDate: s.shift_date,
      shiftLabel: isShiftNumber(s.shift) ? SHIFTS[s.shift].label : `Shift ${s.shift}`,
      submittedAt: s.submitted_at,
    };
  };

  // Rows arrive newest shift first.
  for (const s of shifts) {
    if (s.shift_date === ctx.todayWib) {
      today += 1;
      todayCheckins.push(toCheckin(s));
    }
    if (previousPeriod !== null && inPrevious(ctx, s.shift_date)) previousPeriod += 1;
    if (!inCurrent(ctx, s.shift_date)) continue;

    inPeriod += 1;
    const submitted = stampOf(s.submitted_at);
    stamps.push({ date: s.shift_date, hour: submitted.hour });
    slotCounts.set(s.shift, (slotCounts.get(s.shift) ?? 0) + 1);
    const memberId = firstRel(s.member)?.id;
    if (memberId) {
      const stat = perMember.get(memberId) ?? { count: 0, last: null };
      stat.count += 1;
      if (stat.last === null || s.shift_date > stat.last) stat.last = s.shift_date;
      perMember.set(memberId, stat);
    }
    if (recent.length < 25) recent.push(toCheckin(s));
  }

  const memberStats: MemberDutyStat[] = members
    .map((m) => {
      const person = firstRel(m.people);
      const stat = perMember.get(m.id);
      return {
        memberId: m.id,
        name: person ? memberGreetingName(person) : "Tidak diketahui",
        role: m.role,
        count: stat?.count ?? 0,
        lastShiftDate: stat?.last ?? null,
      };
    })
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, "id"));

  return {
    summary: {
      inPeriod,
      today,
      previousPeriod,
      activeMembersCount: members.length,
      activePengurusCount: members.filter((m) => m.role === "pengurus").length,
      membersOnDuty: memberStats.filter((m) => m.count > 0).length,
    } satisfies ShiftAnalytics,
    stamps,
    slots: ([1, 2, 3] as const).map((n) => ({
      shift: n,
      label: SHIFTS[n].label,
      hours: SHIFTS[n].hours,
      count: slotCounts.get(n) ?? 0,
    })),
    members: memberStats,
    recent,
    todayCheckins,
  };
}

export async function getShiftsPageData(range: DashboardRange): Promise<ShiftsPageData> {
  const ctx = getRangeContext(range);
  const [shifts, members] = await Promise.all([fetchShifts(ctx), fetchActiveMembers()]);
  const a = analyzeShifts(ctx, shifts, members);
  return {
    ...ctx,
    ...a.summary,
    trend: buildTrend(ctx, { absen: a.stamps }),
    slots: a.slots,
    todayCheckins: a.todayCheckins,
    members: a.members,
    recent: a.recent,
  };
}

// ---------------------------------------------------------------------------
// Admin log
// ---------------------------------------------------------------------------

export function getActivityLog(limit: number): Promise<AdminLogItem[]> {
  return listRecentAdminLogs(limit);
}

// ---------------------------------------------------------------------------
// Dashboard summary (short versions of each section)
// ---------------------------------------------------------------------------

export type DashboardData = RangeContext & {
  alerts: {
    activePengurusCount: number;
    unlinkedPengurusCount: number;
    overdueLoansCount: number;
  };
  visits: Pick<VisitAnalytics, "inPeriod" | "today" | "previousPeriod"> & {
    topPurpose: PurposeStat | null;
    topCampus: CampusStat | null;
  };
  loans: Pick<LoanAnalytics, "openCount" | "overdueCount" | "inPeriod" | "previousPeriod"> & {
    topDewey: DeweyStat | null;
    /** The few most urgent open loans. */
    urgent: OpenLoan[];
  };
  shifts: ShiftAnalytics;
  residents: {
    activeCount: number;
    movedOutCount: number;
    keepsAccessCount: number;
    activeStaffCount: number;
  };
  trend: TrendRow[];
  recentLogs: AdminLogItem[];
};

export async function getDashboardData(range: DashboardRange): Promise<DashboardData> {
  const ctx = getRangeContext(range);
  const [visitRows, loanRows, shiftRows, members, people, recentLogs] = await Promise.all([
    fetchVisits(ctx),
    fetchLoans(),
    fetchShifts(ctx),
    fetchActiveMembers(),
    fetchPeople(),
    listRecentAdminLogs(5),
  ]);

  const visits = analyzeVisits(ctx, visitRows);
  const loans = analyzeLoans(ctx, loanRows);
  const shifts = analyzeShifts(ctx, shiftRows, members);
  const campuses = buildCampusStats(visits.visitsByCampus, people);

  let activeCount = 0;
  let movedOutCount = 0;
  let keepsAccessCount = 0;
  let activeStaffCount = 0;
  for (const p of people) {
    if (p.kind === "penghuni") {
      if (p.moved_out_at === null) activeCount += 1;
      else {
        movedOutCount += 1;
        if (p.keeps_access) keepsAccessCount += 1;
      }
    } else if (p.kind === "pegawai" && p.moved_out_at === null) {
      activeStaffCount += 1;
    }
  }

  const pengurus = members.filter((m) => m.role === "pengurus");
  const topPurpose = visits.purposes[0];
  const topCampus = [...campuses].sort((a, b) => b.kunjungan - a.kunjungan)[0];

  return {
    ...ctx,
    alerts: {
      activePengurusCount: pengurus.length,
      unlinkedPengurusCount: pengurus.filter((m) => m.user_id === null).length,
      overdueLoansCount: loans.overdueCount,
    },
    visits: {
      inPeriod: visits.inPeriod,
      today: visits.today,
      previousPeriod: visits.previousPeriod,
      topPurpose: topPurpose && topPurpose.count > 0 ? topPurpose : null,
      topCampus: topCampus && topCampus.kunjungan > 0 ? topCampus : null,
    },
    loans: {
      openCount: loans.openCount,
      overdueCount: loans.overdueCount,
      inPeriod: loans.inPeriod,
      previousPeriod: loans.previousPeriod,
      topDewey: loans.dewey[0] ?? null,
      urgent: loans.openLoans.slice(0, 4),
    },
    shifts: shifts.summary,
    residents: { activeCount, movedOutCount, keepsAccessCount, activeStaffCount },
    trend: buildTrend(ctx, { kunjungan: visits.stamps, peminjaman: loans.stamps }),
    recentLogs,
  };
}
