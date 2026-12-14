// Roster parsing and yearly sync planning. Pure functions with no Next.js or
// Supabase imports, so the same code runs in the CLI script (scripts/sync-roster.mts)
// and, later, in the admin page's CSV upload.
// Imports inside this file must stay relative (no "@/"), because Node runs it directly.

export type RosterEntry = {
  full_name: string;
  angkatan: number;
  kampus: string;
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
  moved_out_at: string | null;
  keeps_access: boolean;
};

export type ParsedRoster = {
  entries: RosterEntry[];
  notes: string[];
  sourceRows: number;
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

/** Must match the generated column residents.name_key in the migration. */
export function toNameKey(input: string): string {
  return input.toLowerCase().replace(/[^a-z0-9]/g, "");
}

export function identityKey(r: { full_name: string; angkatan: number; kampus: string }): string {
  return `${toNameKey(r.full_name)}|${r.angkatan}|${r.kampus.toUpperCase()}`;
}

const cleanSpaces = (s: string) => s.replace(/\s+/g, " ").trim();

/** "MUHAMMAD AFTA NIL 'ULA" -> "Muhammad Afta Nil 'Ula". Only applied to all-caps names. */
function titleCase(name: string): string {
  return name.toLowerCase().replace(/(^|[\s\-'])(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

export function normalizeName(raw: string): string {
  const name = cleanSpaces(raw);
  const isAllCaps = name === name.toUpperCase() && /\p{L}/u.test(name);
  return isAllCaps ? titleCase(name) : name;
}

/** Minimal CSV parser: quoted fields, escaped quotes, CRLF. */
export function parseCsv(text: string): string[][] {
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
    else if (c === ",") {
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

/**
 * Reads the roster CSV. Needs the columns "Nama Lengkap", "Angkatan" and "Kampus";
 * every other column (No, IDs, phone numbers) is ignored on purpose.
 */
export function parseRoster(csvText: string): ParsedRoster {
  const [header = [], ...body] = parseCsv(csvText.replace(/^ï»¿/, ""));
  const find = (label: string) => {
    const i = header.findIndex((h) => cleanSpaces(h).toLowerCase() === label.toLowerCase());
    if (i === -1) throw new Error(`Kolom "${label}" tidak ditemukan. Header: ${header.join(" | ")}`);
    return i;
  };
  const col = { name: find("Nama Lengkap"), angkatan: find("Angkatan"), kampus: find("Kampus") };

  const notes: string[] = [];
  const byIdentity = new Map<string, RosterEntry>();
  const allCapsByKey = new Map<string, boolean>();
  let sourceRows = 0;

  body.forEach((r, index) => {
    const line = index + 2;
    const rawName = r[col.name] ?? "";
    if (!cleanSpaces(rawName)) return; // empty trailing rows
    sourceRows++;

    const full_name = normalizeName(rawName);
    const angkatan = Number.parseInt(cleanSpaces(r[col.angkatan] ?? ""), 10);
    const kampus = cleanSpaces(r[col.kampus] ?? "").toUpperCase();
    if (!Number.isInteger(angkatan) || angkatan < 0 || angkatan > 99 || !kampus) {
      notes.push(`baris ${line}: angkatan/kampus kosong atau salah untuk "${full_name}", dilewati`);
      return;
    }

    const entry: RosterEntry = { full_name, angkatan, kampus, line };
    const key = identityKey(entry);
    const wasAllCaps = rawName === rawName.toUpperCase();
    const existing = byIdentity.get(key);
    if (existing) {
      notes.push(`baris ${line}: "${full_name}" sama dengan baris ${existing.line}, digabung`);
      // Keep the first row, unless it was written in all caps and this one is not.
      if (!(allCapsByKey.get(key) && !wasAllCaps)) return;
    }
    byIdentity.set(key, entry);
    allCapsByKey.set(key, wasAllCaps);
  });

  return { entries: [...byIdentity.values()], notes, sourceRows };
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
 * Compares the new roster with the database.
 * mode "sync": the roster is the complete list of current residents (yearly update).
 * mode "add": only add or re-admit people; nobody is marked as moved out (mid-year additions).
 */
export function planSync(entries: RosterEntry[], everyone: ExistingResident[], mode: "sync" | "add"): SyncPlan {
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
