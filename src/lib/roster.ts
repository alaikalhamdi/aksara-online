// Roster parsing and yearly sync planning. Pure functions with no Next.js or
// Supabase imports, so the same code runs in the CLI script (scripts/sync-roster.mts)
// and in the admin page's CSV upload.
// Imports inside this file must stay relative (no "@/"), because Node runs it directly.

export type RosterMode = "sync" | "sync_angkatan" | "add";

export type RosterEntry = {
  full_name: string;
  angkatan: number;
  kampus: string;
  whatsapp: string | null;
  /** 1-based line in the CSV, for messages. */
  line: number;
};

/** A row of public.people. Only kind "penghuni" takes part in the roster sync. */
export type ExistingResident = {
  id: string;
  kind: "penghuni" | "pegawai";
  full_name: string;
  angkatan: number;
  kampus: string;
  whatsapp: string | null;
  moved_out_at: string | null;
  keeps_access: boolean;
};

export type ParseRosterOptions = {
  defaultAngkatan?: number | null;
};

export type DetectedRosterColumns = {
  name: string | null;
  kampus: string | null;
  kampusCode: string | null;
  angkatan: string | null;
  nimp: string | null;
  status: string | null;
  whatsapp: string | null;
  delimiter: "," | ";" | "\t";
  headerRow: number;
};

export type RosterInspection =
  | {
      ok: true;
      columns: DetectedRosterColumns;
      needsDefaultAngkatan: boolean;
    }
  | {
      ok: false;
      error: string;
    };

export type ParsedRoster = {
  entries: RosterEntry[];
  notes: string[];
  sourceRows: number;
  angkatans: number[];
  skippedInactive: number;
  columns: DetectedRosterColumns;
  usedDefaultAngkatan: boolean;
};

export type SyncPlan = {
  /** On the roster, not in the database. */
  added: RosterEntry[];
  /** On the roster and already a current resident. Name spelling may be refreshed. */
  staying: { entry: RosterEntry; resident: ExistingResident }[];
  /** On the roster, previously marked as moved out. */
  returning: { entry: RosterEntry; resident: ExistingResident }[];
  /** Current residents missing from the roster: will be marked as moved out. */
  leaving: ExistingResident[];
  /** Pairs that look like the same person with a changed spelling. */
  possibleRenames: { entry: RosterEntry; resident: ExistingResident }[];
};

/** Must match the generated column people.name_key in the migration. */
export function toNameKey(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function identityKey(r: { full_name: string; angkatan: number; kampus: string }): string {
  return `${toNameKey(r.full_name)}|${r.angkatan}|${r.kampus.toUpperCase()}`;
}

const INVISIBLE_CHARS_RE = /[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g;

const cleanSpaces = (s: string) => s.replace(INVISIBLE_CHARS_RE, "").replace(/\s+/g, " ").trim();

/** "MUHAMMAD AFTA NIL 'ULA" -> "Muhammad Afta Nil 'Ula". Only applied to all-caps names. */
function titleCase(name: string): string {
  return name.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function normalizeName(raw: string): string {
  const name = cleanSpaces(raw);
  const isAllCaps = name === name.toUpperCase() && /\p{L}/u.test(name);
  return isAllCaps ? titleCase(name) : name;
}

export type RenameDecision = "rename" | "separate";

export type ResolvedSyncPlan = {
  added: RosterEntry[];
  staying: { entry: RosterEntry; resident: ExistingResident }[];
  returning: { entry: RosterEntry; resident: ExistingResident }[];
  leaving: ExistingResident[];
  renamed: { entry: RosterEntry; resident: ExistingResident }[];
  spellingUpdates: { entry: RosterEntry; resident: ExistingResident }[];
  whatsappUpdates: { entry: RosterEntry; resident: ExistingResident }[];
};

export const MASS_REMOVAL_RATIO = 0.75;

export function renamePairKey(
  residentId: string,
  entry: Pick<RosterEntry, "full_name" | "angkatan" | "kampus">,
): string {
  return `${residentId}::${identityKey(entry)}`;
}

export function isMassRemoval(activeCount: number, leavingCount: number): boolean {
  return activeCount > 0 && leavingCount / activeCount > MASS_REMOVAL_RATIO;
}

const CAMPUS_MAP: Readonly<Record<string, string>> = {
  its: "ITS",
  "institut teknologi sepuluh nopember": "ITS",
  "institut teknologi sepuluh november": "ITS",
  "02": "ITS",
  "2": "ITS",
  unair: "UNAIR",
  "universitas airlangga": "UNAIR",
  "03": "UNAIR",
  "3": "UNAIR",
  unesa: "UNESA",
  "universitas negeri surabaya": "UNESA",
  "38": "UNESA",
  upnvjt: "UPNVJT",
  upn: "UPNVJT",
  "upn veteran jawa timur": "UPNVJT",
  "upn veteran jatim": "UPNVJT",
  "universitas pembangunan nasional veteran jawa timur": "UPNVJT",
  "universitas pembangunan nasional veteran jatim": "UPNVJT",
  "63": "UPNVJT",
};

const CAMPUS_CODE_MAP: Readonly<Record<string, string>> = {
  "02": "ITS",
  "2": "ITS",
  "03": "UNAIR",
  "3": "UNAIR",
  "38": "UNESA",
  "63": "UPNVJT",
};

export function normalizeKampus(raw: string, rawCode?: string): string {
  const cleaned = cleanSpaces(raw);
  if (cleaned) {
    const normalized = cleaned
      .toLowerCase()
      .replace(/["'“”‘’().,\-_/]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    const mapped = CAMPUS_MAP[normalized];
    if (mapped) return mapped;
    return cleaned.toUpperCase();
  }
  if (rawCode) {
    const code = cleanSpaces(rawCode);
    const mappedCode = CAMPUS_CODE_MAP[code];
    if (mappedCode) return mappedCode;
  }
  return "";
}

export function normalizeWhatsapp(raw: string): string | null {
  const cleaned = cleanSpaces(raw);
  let digits = cleaned.replace(/\D+/g, "");
  if (!digits) return null;

  if (digits.startsWith("0")) {
    digits = `62${digits.slice(1)}`;
  } else if (digits.startsWith("620")) {
    digits = `62${digits.slice(3)}`;
  } else if (digits.startsWith("8") && digits.length >= 8 && digits.length <= 13) {
    digits = `62${digits}`;
  }

  return /^[1-9][0-9]{7,14}$/.test(digits) ? digits : null;
}

export function formatWhatsappDisplay(whatsapp: string | null | undefined): string {
  if (!whatsapp) return "";
  if (whatsapp.startsWith("62") && whatsapp.length >= 10) {
    const rest = whatsapp.slice(2);
    return `+62 ${rest.slice(0, 3)}-${rest.slice(3, 7)}-${rest.slice(7)}`;
  }
  return `+${whatsapp}`;
}

export function parseAngkatanValue(raw: string): number | null {
  const cleaned = cleanSpaces(raw).replace(/^(?:angkatan|akt\.?)\s*/i, "");
  if (!/^[0-9]{1,4}$/.test(cleaned)) return null;
  const n = Number.parseInt(cleaned, 10);
  if (cleaned.length <= 2) {
    return n >= 0 && n <= 99 ? n : null;
  }
  if (cleaned.length === 4 && n >= 2000 && n <= 2099) {
    return n % 100;
  }
  return null;
}

function parseAngkatanFromNimp(raw: string): number | null {
  const cleaned = cleanSpaces(raw);
  const match = /^([0-9]{2})[0-9]{7}$/.exec(cleaned);
  if (!match) return null;
  return Number.parseInt(match[1], 10);
}

function stripBomAndSep(csvText: string): {
  text: string;
  explicitDelimiter: "," | ";" | "\t" | null;
  lineOffset: number;
} {
  const withoutBom = csvText.replace(/^(?:\uFEFF|ï»¿)/, "");
  const sepMatch = /^sep=([,;\t])(?:\r\n|\r|\n)/i.exec(withoutBom);
  if (!sepMatch) {
    return { text: withoutBom, explicitDelimiter: null, lineOffset: 0 };
  }
  const sepChar = sepMatch[1];
  const explicitDelimiter: "," | ";" | "\t" =
    sepChar === ";" ? ";" : sepChar === "\t" ? "\t" : ",";
  return {
    text: withoutBom.slice(sepMatch[0].length),
    explicitDelimiter,
    lineOffset: 1,
  };
}

function detectDelimiter(text: string): "," | ";" | "\t" {
  let quoted = false;
  let commas = 0;
  let semicolons = 0;
  let tabs = 0;
  let hasContent = false;
  let recordsChecked = 0;

  const evaluate = (): "," | ";" | "\t" | null => {
    if (!hasContent) return null;
    recordsChecked++;
    if (semicolons >= 2 || commas >= 2 || tabs >= 2) {
      if (semicolons > commas && semicolons >= tabs && semicolons >= 2) return ";";
      if (tabs > commas && tabs >= semicolons && tabs >= 2) return "\t";
      if (commas >= 2) return ",";
    }
    return null;
  };

  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        i++;
      } else if (c === '"') {
        quoted = false;
      }
      hasContent = true;
      continue;
    }

    if (c === '"') {
      quoted = true;
      hasContent = true;
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      const found = evaluate();
      if (found) return found;
      if (recordsChecked >= 5) break;
      commas = 0;
      semicolons = 0;
      tabs = 0;
      hasContent = false;
    } else {
      hasContent = true;
      if (c === ",") commas++;
      else if (c === ";") semicolons++;
      else if (c === "\t") tabs++;
    }
  }

  if (recordsChecked < 5) {
    const found = evaluate();
    if (found) return found;
  }

  if (semicolons > commas && semicolons >= tabs && semicolons >= 2) return ";";
  if (tabs > commas && tabs >= semicolons && tabs >= 2) return "\t";
  return ",";
}

/** Minimal CSV parser: quoted fields, escaped quotes, CRLF. */
export function parseCsv(text: string, delimiter: "," | ";" | "\t" = ","): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        field += '"';
        i++;
      } else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) {
      row.push(field);
      field = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += c;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

const NAME_HEADERS = ["nama lengkap", "nama"];
const KAMPUS_HEADERS = [
  "kampus",
  "universitas",
  "universitas diterima di amn pada hasil pengumuman",
  "perguruan tinggi",
  "asal kampus",
];
const KAMPUS_CODE_HEADERS = ["kode kampus"];
const ANGKATAN_HEADERS = ["angkatan", "tahun masuk", "thn masuk"];
const NIMP_HEADERS = ["nimp", "nimp amn sby"];
const STATUS_HEADERS = ["status penghuni", "status"];
const WHATSAPP_HEADERS = [
  "nomor whatsapp",
  "nomor whatsapp aktif",
  "no whatsapp",
  "no. whatsapp",
  "no wa",
  "no. wa",
  "whatsapp",
  "wa",
];
const PHONE_FALLBACK_HEADERS = [
  "no. hp",
  "no hp",
  "nomor telfon aktif",
  "nomor telepon aktif",
  "no. telp",
  "no telp",
  "hp",
  "telepon",
];

function findHeaderIndex(normalizedHeaders: string[], aliases: readonly string[]): number {
  for (const alias of aliases) {
    const idx = normalizedHeaders.indexOf(alias);
    if (idx !== -1) return idx;
  }
  return -1;
}

type LocatedRoster = {
  rows: string[][];
  headerRowIndex: number;
  lineOffset: number;
  col: {
    name: number;
    kampus: number;
    kampusCode: number;
    angkatan: number;
    nimp: number;
    status: number;
    whatsapp: number;
    phoneFallback: number;
  };
  columns: DetectedRosterColumns;
  needsDefaultAngkatan: boolean;
};

function locateRosterColumns(csvText: string): { ok: true; data: LocatedRoster } | { ok: false; error: string } {
  const { text, explicitDelimiter, lineOffset } = stripBomAndSep(csvText);
  const delimiter = explicitDelimiter ?? detectDelimiter(text);
  const rows = parseCsv(text, delimiter);

  const maxScan = Math.min(rows.length - 1, 5);
  for (let rowIndex = 0; rowIndex <= maxScan; rowIndex++) {
    const rawHeader = rows[rowIndex] ?? [];
    const normalized = rawHeader.map((h) => cleanSpaces(h).toLowerCase());
    const nameIdx = findHeaderIndex(normalized, NAME_HEADERS);
    const kampusIdx = findHeaderIndex(normalized, KAMPUS_HEADERS);
    const kampusCodeIdx = findHeaderIndex(normalized, KAMPUS_CODE_HEADERS);

    if (nameIdx !== -1 && (kampusIdx !== -1 || kampusCodeIdx !== -1)) {
      const angkatanIdx = findHeaderIndex(normalized, ANGKATAN_HEADERS);
      const nimpIdx = findHeaderIndex(normalized, NIMP_HEADERS);
      const statusIdx = findHeaderIndex(normalized, STATUS_HEADERS);
      const whatsappIdx = findHeaderIndex(normalized, WHATSAPP_HEADERS);
      const phoneFallbackIdx = findHeaderIndex(normalized, PHONE_FALLBACK_HEADERS);
      const headerLabel = (idx: number) => (idx !== -1 ? cleanSpaces(rawHeader[idx] ?? "") : null);

      const columns: DetectedRosterColumns = {
        name: headerLabel(nameIdx),
        kampus: headerLabel(kampusIdx),
        kampusCode: headerLabel(kampusCodeIdx),
        angkatan: headerLabel(angkatanIdx),
        nimp: headerLabel(nimpIdx),
        status: headerLabel(statusIdx),
        whatsapp: headerLabel(whatsappIdx) ?? headerLabel(phoneFallbackIdx),
        delimiter,
        headerRow: rowIndex + 1 + lineOffset,
      };

      return {
        ok: true,
        data: {
          rows,
          headerRowIndex: rowIndex,
          lineOffset,
          col: {
            name: nameIdx,
            kampus: kampusIdx,
            kampusCode: kampusCodeIdx,
            angkatan: angkatanIdx,
            nimp: nimpIdx,
            status: statusIdx,
            whatsapp: whatsappIdx,
            phoneFallback: phoneFallbackIdx,
          },
          columns,
          needsDefaultAngkatan: angkatanIdx === -1 && nimpIdx === -1,
        },
      };
    }
  }

  const firstNonEmpty = rows.find((r) => r.some((cell) => cleanSpaces(cell) !== "")) ?? [];
  const firstNormalized = firstNonEmpty.map((h) => cleanSpaces(h).toLowerCase());
  const hasName = findHeaderIndex(firstNormalized, NAME_HEADERS) !== -1;
  const missingLabel = hasName ? "Kampus / Universitas" : "Nama Lengkap / Nama";
  const headerPreview = firstNonEmpty.map((h) => cleanSpaces(h)).filter(Boolean).join(" | ");

  return {
    ok: false,
    error: `Kolom "${missingLabel}" tidak ditemukan. Header: ${headerPreview || "(kosong)"}`,
  };
}

export function inspectRosterCsv(csvText: string): RosterInspection {
  const located = locateRosterColumns(csvText);
  if (!located.ok) return located;
  return {
    ok: true,
    columns: located.data.columns,
    needsDefaultAngkatan: located.data.needsDefaultAngkatan,
  };
}

/**
 * Reads the roster CSV. Supports both the legacy sheet ("Nama Lengkap", "Angkatan",
 * "Kampus") and official AMN Surabaya Excel exports ("NAMA LENGKAP", "UNIVERSITAS",
 * "TAHUN MASUK" / "NIMP" / manual default angkatan, optional "STATUS PENGHUNI").
 */
export function parseRoster(csvText: string, options: ParseRosterOptions = {}): ParsedRoster {
  const located = locateRosterColumns(csvText);
  if (!located.ok) {
    throw new Error(located.error);
  }

  const { rows, headerRowIndex, lineOffset, col, columns, needsDefaultAngkatan } = located.data;

  let defaultAngkatan: number | null = null;
  if (options.defaultAngkatan !== undefined && options.defaultAngkatan !== null) {
    if (
      !Number.isInteger(options.defaultAngkatan) ||
      options.defaultAngkatan < 0 ||
      options.defaultAngkatan > 99
    ) {
      throw new Error("Angkatan bawaan harus berupa angka 2 digit (0–99) atau 4 digit (2000–2099).");
    }
    defaultAngkatan = options.defaultAngkatan;
  }

  if (needsDefaultAngkatan && defaultAngkatan === null) {
    throw new Error(
      'Kolom "Angkatan" atau "Tahun Masuk" tidak ditemukan di CSV. Isi kolom Angkatan bawaan (mis. 26 atau 2026) terlebih dahulu.',
    );
  }

  const body = rows.slice(headerRowIndex + 1);
  const notes: string[] = [];
  const byIdentity = new Map<string, RosterEntry>();
  const allCapsByKey = new Map<string, boolean>();
  const angkatanSet = new Set<number>();
  let sourceRows = 0;
  let skippedInactive = 0;
  let usedDefaultAngkatan = false;

  body.forEach((r, index) => {
    const line = headerRowIndex + 2 + lineOffset + index;
    const rawName = r[col.name] ?? "";
    if (!cleanSpaces(rawName)) return; // empty trailing rows
    sourceRows++;

    const full_name = normalizeName(rawName);

    if (col.status !== -1) {
      const rawStatus = cleanSpaces(r[col.status] ?? "");
      if (rawStatus !== "" && rawStatus.toUpperCase() !== "AKTIF") {
        skippedInactive++;
        notes.push(`baris ${line}: status "${rawStatus}" bukan AKTIF untuk "${full_name}", dilewati`);
        return;
      }
    }

    let angkatan: number | null = null;
    if (col.angkatan !== -1) {
      angkatan = parseAngkatanValue(r[col.angkatan] ?? "");
    }
    if (angkatan === null && col.nimp !== -1) {
      angkatan = parseAngkatanFromNimp(r[col.nimp] ?? "");
    }
    if (angkatan === null && defaultAngkatan !== null) {
      angkatan = defaultAngkatan;
      usedDefaultAngkatan = true;
    }

    const rawKampus = col.kampus !== -1 ? (r[col.kampus] ?? "") : "";
    const rawKampusCode = col.kampusCode !== -1 ? (r[col.kampusCode] ?? "") : undefined;
    const kampus = normalizeKampus(rawKampus, rawKampusCode);

    if (angkatan === null || !Number.isInteger(angkatan) || angkatan < 0 || angkatan > 99 || !kampus) {
      notes.push(`baris ${line}: angkatan/kampus kosong atau salah untuk "${full_name}", dilewati`);
      return;
    }
    if (full_name.length > 120 || kampus.length > 40) {
      notes.push(`baris ${line}: nama atau kampus terlalu panjang untuk "${full_name.slice(0, 40)}", dilewati`);
      return;
    }

    const rawWa = col.whatsapp !== -1 ? (r[col.whatsapp] ?? "") : "";
    const rawPhone = col.phoneFallback !== -1 ? (r[col.phoneFallback] ?? "") : "";
    let whatsapp = normalizeWhatsapp(rawWa);
    if (whatsapp === null && rawPhone) {
      whatsapp = normalizeWhatsapp(rawPhone);
    }
    if (whatsapp === null) {
      const rawContact = cleanSpaces(rawWa || rawPhone);
      if (rawContact && rawContact !== "-" && rawContact !== "0") {
        notes.push(`baris ${line}: nomor WhatsApp tidak valid untuk "${full_name}", diabaikan`);
      }
    }

    const entry: RosterEntry = { full_name, angkatan, kampus, whatsapp, line };
    const key = identityKey(entry);
    const cleanedRawName = cleanSpaces(rawName);
    const wasAllCaps = cleanedRawName === cleanedRawName.toUpperCase();
    const existing = byIdentity.get(key);
    if (existing) {
      notes.push(`baris ${line}: "${full_name}" sama dengan baris ${existing.line}, digabung`);
      // Keep the first row, unless it was written in all caps and this one is not.
      if (!(allCapsByKey.get(key) && !wasAllCaps)) {
        if (existing.whatsapp === null && entry.whatsapp !== null) {
          byIdentity.set(key, { ...existing, whatsapp: entry.whatsapp });
        }
        return;
      }
      if (entry.whatsapp === null && existing.whatsapp !== null) {
        entry.whatsapp = existing.whatsapp;
      }
    }
    byIdentity.set(key, entry);
    allCapsByKey.set(key, wasAllCaps);
    angkatanSet.add(angkatan);
  });

  return {
    entries: [...byIdentity.values()],
    notes,
    sourceRows,
    angkatans: [...angkatanSet].sort((a, b) => a - b),
    skippedInactive,
    columns,
    usedDefaultAngkatan,
  };
}

/** Levenshtein distance, capped for speed. */
function editDistance(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    let rowMin = i;
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      rowMin = Math.min(rowMin, cur[j]);
    }
    if (rowMin > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Counts active residents inside the scope of the chosen sync mode.
 * Used for the >75% mass-removal safety check.
 */
export function countActiveInScope(
  everyone: ExistingResident[],
  entries: RosterEntry[],
  mode: RosterMode,
): number {
  const active = everyone.filter((r) => r.kind === "penghuni" && !r.moved_out_at);
  if (mode === "add") return 0;
  if (mode === "sync") return active.length;
  const scoped = new Set(entries.map((e) => e.angkatan));
  return active.filter((r) => scoped.has(r.angkatan)).length;
}

/**
 * Compares the new roster with the database.
 * mode "sync": the roster is the complete list of current residents (yearly update).
 * mode "sync_angkatan": complete list for the angkatan(s) present in the roster; other cohorts are untouched.
 * mode "add": only add or re-admit people; nobody is marked as moved out (mid-year additions).
 */
export function planSync(entries: RosterEntry[], everyone: ExistingResident[], mode: RosterMode): SyncPlan {
  // Staff (pegawai) are never on the roster and must never be marked as moved out by it.
  const existing = everyone.filter((r) => r.kind === "penghuni");
  const byKey = new Map(existing.map((r) => [identityKey(r), r]));
  const onRoster = new Set<string>();
  const plan: SyncPlan = { added: [], staying: [], returning: [], leaving: [], possibleRenames: [] };

  for (const entry of entries) {
    const key = identityKey(entry);
    onRoster.add(key);
    const resident = byKey.get(key);
    if (!resident) plan.added.push(entry);
    else if (resident.moved_out_at) plan.returning.push({ entry, resident });
    else plan.staying.push({ entry, resident });
  }

  if (mode === "sync") {
    plan.leaving = existing.filter((r) => !r.moved_out_at && !onRoster.has(identityKey(r)));
  } else if (mode === "sync_angkatan") {
    const scoped = new Set(entries.map((e) => e.angkatan));
    plan.leaving = existing.filter(
      (r) => !r.moved_out_at && scoped.has(r.angkatan) && !onRoster.has(identityKey(r)),
    );
  }

  // A spelling change shows up as one "added" and one "leaving" with a similar name.
  for (const entry of plan.added) {
    const a = toNameKey(entry.full_name);
    for (const resident of plan.leaving) {
      if (resident.angkatan !== entry.angkatan || resident.kampus !== entry.kampus) continue;
      if (editDistance(a, toNameKey(resident.full_name), 3) <= 3) plan.possibleRenames.push({ entry, resident });
    }
  }

  return plan;
}

/**
 * Resolves interactive typo decisions ("rename" vs "separate") into concrete DB operations.
 */
export function resolveSyncPlan(
  plan: SyncPlan,
  decisions: Record<string, RenameDecision>,
): { ok: true; resolved: ResolvedSyncPlan } | { ok: false; error: string } {
  const renamed: { entry: RosterEntry; resident: ExistingResident }[] = [];
  const usedResidentIds = new Set<string>();
  const usedEntryKeys = new Set<string>();

  for (const pair of plan.possibleRenames) {
    const key = renamePairKey(pair.resident.id, pair.entry);
    const decision = decisions[key];
    if (decision !== "rename" && decision !== "separate") {
      return {
        ok: false,
        error: "Masih ada kemungkinan salah ketik yang belum dipilih keputusannya.",
      };
    }
    if (decision === "rename") {
      const entryKey = identityKey(pair.entry);
      if (usedResidentIds.has(pair.resident.id) || usedEntryKeys.has(entryKey)) {
        return {
          ok: false,
          error: "Satu penghuni atau satu baris CSV tidak bisa digabungkan lebih dari sekali.",
        };
      }
      usedResidentIds.add(pair.resident.id);
      usedEntryKeys.add(entryKey);
      renamed.push(pair);
    }
  }

  return {
    ok: true,
    resolved: {
      added: plan.added.filter((entry) => !usedEntryKeys.has(identityKey(entry))),
      staying: plan.staying,
      returning: plan.returning,
      leaving: plan.leaving.filter((resident) => !usedResidentIds.has(resident.id)),
      renamed,
      spellingUpdates: plan.staying.filter(
        ({ entry, resident }) => entry.full_name !== resident.full_name,
      ),
      whatsappUpdates: plan.staying.filter(
        ({ entry, resident }) => entry.whatsapp !== null && entry.whatsapp !== resident.whatsapp,
      ),
    },
  };
}
