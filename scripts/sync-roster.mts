// Sync the resident roster CSV with public.people (kind = penghuni only; staff are untouched).
//
//   npm run roster -- "<roster.csv>"                 dry run: show what would change
//   npm run roster -- "<roster.csv>" --apply         yearly sync: roster = all current residents
//   npm run roster -- "<roster.csv>" --add --apply   mid-year: only add / re-admit, nobody moves out
//
// Safety stops (override with --force after checking the report):
//   - possible spelling changes between the database and the new roster
//   - more than 75% of current residents would be marked as moved out
//
// The CSV holds real personal data: keep it outside the repository. Only the
// columns "Nama Lengkap", "Angkatan" and "Kampus" are read.

import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { parseRoster, planSync, type ExistingResident } from "../src/lib/roster.ts";

const args = process.argv.slice(2);
const csvPath = args.find((a) => !a.startsWith("--"));
const apply = args.includes("--apply");
const force = args.includes("--force");
const mode = args.includes("--add") ? "add" : "sync";

if (!csvPath) {
  console.error('Usage: npm run roster -- "<roster.csv>" [--add] [--apply] [--force]');
  process.exit(1);
}

const roster = parseRoster(readFileSync(csvPath, "utf8"));

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const supabase = url && secret ? createClient(url, secret, { auth: { persistSession: false } }) : null;

let existing: ExistingResident[] = [];
if (supabase) {
  const { data, error } = await supabase
    .from("people")
    .select("id, kind, full_name, angkatan, kampus, moved_out_at, keeps_access")
    .eq("kind", "penghuni")
    .range(0, 9999);
  if (error) {
    console.error("Could not read residents:", error.message);
    process.exit(1);
  }
  existing = data;
} else if (apply) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local to apply.");
  process.exit(1);
} else {
  console.log("(No Supabase credentials: comparing against an empty database.)\n");
}

const plan = planSync(roster.entries, existing, mode);
const current = existing.filter((r) => !r.moved_out_at).length;
const who = (r: { full_name: string; kampus: string; angkatan: number }) => `${r.full_name} (${r.kampus} ${r.angkatan})`;

console.log(`Mode: ${mode === "sync" ? "yearly sync (roster = all current residents)" : "add only"}`);
console.log(`Roster: ${roster.sourceRows} rows with a name -> ${roster.entries.length} people`);
console.log(`Database: ${existing.length} residents, ${current} still living in the dorm\n`);
console.log(`  New:          ${plan.added.length}`);
console.log(`  Staying:      ${plan.staying.length}`);
console.log(`  Returning:    ${plan.returning.length}`);
console.log(`  Moving out:   ${plan.leaving.length}${plan.leaving.some((r) => r.keeps_access) ? ` (${plan.leaving.filter((r) => r.keeps_access).length} keep access as ex club members)` : ""}`);

if (roster.notes.length) {
  console.log(`\nNotes from the CSV (${roster.notes.length}):`);
  for (const n of roster.notes) console.log(`  ${n}`);
}
if (existing.length > 0) {
  if (plan.leaving.length) console.log(`\nMoving out:\n${plan.leaving.map((r) => `  - ${who(r)}`).join("\n")}`);
  if (plan.returning.length) console.log(`\nReturning:\n${plan.returning.map(({ entry }) => `  + ${who(entry)}`).join("\n")}`);
  if (plan.added.length) console.log(`\nNew:\n${plan.added.map((e) => `  + ${who(e)}  [line ${e.line}]`).join("\n")}`);
}

const stops: string[] = [];
if (plan.possibleRenames.length) {
  console.log("\nPossible spelling changes (same person under a new spelling?):");
  for (const { entry, resident } of plan.possibleRenames) {
    console.log(`  database "${resident.full_name}"  vs  roster line ${entry.line} "${entry.full_name}"`);
  }
  stops.push("possible spelling changes: fix the name in the sheet (or in the database) so they match");
}
if (current > 0 && plan.leaving.length / current > 0.75) {
  stops.push(`${plan.leaving.length} of ${current} current residents would move out: is this the right file?`);
}

if (!apply) {
  console.log("\nDry run. Nothing written. Add --apply to write these changes.");
  process.exit(0);
}
if (stops.length && !force) {
  console.error(`\nStopped:\n${stops.map((s) => `  - ${s}`).join("\n")}\nCheck the report, then re-run with --force if it is correct.`);
  process.exit(1);
}
if (!supabase) process.exit(1); // unreachable; narrows the type

const fail = (step: string, message: string): never => {
  console.error(`${step} failed: ${message}. Changes before this step were saved; re-run the same command to finish.`);
  process.exit(1);
};

if (plan.added.length) {
  const { error } = await supabase
    .from("people")
    .insert(plan.added.map(({ full_name, angkatan, kampus }) => ({ kind: "penghuni", full_name, angkatan, kampus })));
  if (error) fail("Adding new residents", error.message);
}

for (const { entry, resident } of plan.returning) {
  const { error } = await supabase
    .from("people")
    .update({ moved_out_at: null, full_name: entry.full_name })
    .eq("id", resident.id);
  if (error) fail("Re-admitting residents", error.message);
}

for (const { entry, resident } of plan.staying) {
  if (entry.full_name === resident.full_name) continue;
  const { error } = await supabase.from("people").update({ full_name: entry.full_name }).eq("id", resident.id);
  if (error) fail("Updating name spelling", error.message);
}

if (plan.leaving.length) {
  const { error } = await supabase
    .from("people")
    .update({ moved_out_at: new Date().toISOString() })
    .in("id", plan.leaving.map((r) => r.id));
  if (error) fail("Marking residents as moved out", error.message);
}

console.log("\nDone.");
