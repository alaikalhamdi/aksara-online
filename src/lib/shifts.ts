export const SHIFTS = {
  1: { number: 1 as const, label: "Shift I", hours: "09.00 sampai 13.00 WIB" },
  2: { number: 2 as const, label: "Shift II", hours: "13.00 sampai 17.00 WIB" },
  3: { number: 3 as const, label: "Shift III", hours: "17.00 sampai 21.00 WIB" },
} as const;

export type ShiftNumber = keyof typeof SHIFTS;

export function isShiftNumber(n: unknown): n is ShiftNumber {
  return n === 1 || n === 2 || n === 3;
}

export const PHOTO_KINDS = [
  {
    kind: "kondisi" as const,
    label: "Foto kondisi perpustakaan",
    hint: "Kondisi ruangan perpustakaan di akhir shift (1 sampai 3 foto).",
  },
  {
    kind: "audit" as const,
    label: "Foto bukti audit buku",
    hint: "Bukti kegiatan audit buku selama shift (1 sampai 3 foto).",
  },
] as const;

export type PhotoKind = (typeof PHOTO_KINDS)[number]["kind"];

export const MIN_PHOTOS_PER_KIND = 1;
export const MAX_PHOTOS_PER_KIND = 3;
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

export type AllowedImageType = (typeof ALLOWED_IMAGE_TYPES)[number];

export function isAllowedImageType(value: string): value is AllowedImageType {
  return (ALLOWED_IMAGE_TYPES as readonly string[]).includes(value);
}

const wibPartsFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Jakarta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const wibDateLabelFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

const wibTimeFormatter = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

export function getWibParts(now: Date = new Date()): {
  date: string;
  hour: number;
  minute: number;
} {
  const parts = wibPartsFormatter.formatToParts(now);
  const byType = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "";

  const year = byType("year");
  const month = byType("month");
  const day = byType("day");
  const hour = Number(byType("hour"));
  const minute = Number(byType("minute"));

  return {
    date: `${year}-${month}-${day}`,
    hour,
    minute,
  };
}

export function subtractOneCalendarDay(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  const prev = new Date(Date.UTC(y, m - 1, d - 1));
  return prev.toISOString().slice(0, 10);
}

/**
 * Shift 3 check-ins submitted after midnight (before 06:00 WIB) count toward
 * the previous calendar day's Shift 3.
 */
export function computeShiftDate(
  shift: ShiftNumber,
  now: Date = new Date(),
): string {
  const { date, hour } = getWibParts(now);
  if (shift === 3 && hour < 6) {
    return subtractOneCalendarDay(date);
  }
  return date;
}

export function defaultShiftForNow(now: Date = new Date()): ShiftNumber {
  const { hour } = getWibParts(now);
  if (hour < 6) return 3;
  if (hour < 14) return 1;
  if (hour < 18) return 2;
  return 3;
}

export function formatWibDateLabel(isoDate: string): string {
  return wibDateLabelFormatter.format(new Date(`${isoDate}T12:00:00+07:00`));
}

export function formatWibTime(isoTimestamp: string): string {
  return wibTimeFormatter.format(new Date(isoTimestamp));
}
