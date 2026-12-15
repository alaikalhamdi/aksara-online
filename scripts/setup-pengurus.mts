// Link the first active pengurus in club_members to a Supabase Auth account.
//
//   npm run pengurus -- "<email>" [--person-id=<uuid>]
//
// Creates an Email + Password auth user with a one-time temporary password,
// writes club_members.user_id, and records an entry in admin_log.

import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const PASSWORD_ALPHABET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789";

function generateTemporaryPassword(): string {
  const limit = 256 - (256 % PASSWORD_ALPHABET.length);
  const chars: string[] = [];
  while (chars.length < 12) {
    const buf = randomBytes(24);
    for (const byte of buf) {
      if (byte >= limit) continue;
      chars.push(PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length]);
      if (chars.length === 12) break;
    }
  }
  return `${chars.slice(0, 4).join("")}-${chars.slice(4, 8).join("")}-${chars.slice(8, 12).join("")}`;
}

const args = process.argv.slice(2);
const emailArg = args.find((a) => !a.startsWith("--"))?.trim().toLowerCase();
const personIdFlag = args.find((a) => a.startsWith("--person-id="));
const personIdArg = personIdFlag
  ? personIdFlag.slice("--person-id=".length).trim()
  : null;

if (!emailArg || !EMAIL_RE.test(emailArg)) {
  console.error('Usage: npm run pengurus -- "<email>" [--person-id=<uuid>]');
  process.exit(1);
}
if (personIdArg !== null && !UUID_RE.test(personIdArg)) {
  console.error("Invalid --person-id UUID.");
  process.exit(1);
}

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error(
    "NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local.",
  );
  process.exit(1);
}

const supabase = createClient(url, secret, {
  auth: { persistSession: false, autoRefreshToken: false },
});

let query = supabase
  .from("club_members")
  .select("id, person_id")
  .eq("role", "pengurus")
  .is("ended_on", null)
  .is("user_id", null);

if (personIdArg) {
  query = query.eq("person_id", personIdArg);
}

const { data: candidates, error: lookupError } = await query;
if (lookupError) {
  console.error("Could not query club_members:", lookupError.message);
  process.exit(1);
}

if (!candidates || candidates.length === 0) {
  console.error("No unlinked active pengurus found matching that criteria.");
  process.exit(1);
}
if (candidates.length > 1) {
  console.error(
    `Found ${candidates.length} unlinked active pengurus. Re-run with --person-id=<uuid>.`,
  );
  process.exit(1);
}

const target = candidates[0];
const tempPassword = generateTemporaryPassword();

const { data: created, error: createError } =
  await supabase.auth.admin.createUser({
    email: emailArg,
    password: tempPassword,
    email_confirm: true,
  });

if (createError || !created.user) {
  console.error(
    "Could not create auth user:",
    createError?.message ?? "unknown error",
  );
  process.exit(1);
}

const { data: linked, error: linkError } = await supabase
  .from("club_members")
  .update({ user_id: created.user.id })
  .eq("id", target.id)
  .is("user_id", null)
  .select("id")
  .maybeSingle();

if (linkError || !linked) {
  await supabase.auth.admin.deleteUser(created.user.id);
  console.error(
    "Could not link club_members.user_id:",
    linkError?.message ?? "row changed",
  );
  process.exit(1);
}

const { error: logError } = await supabase.from("admin_log").insert({
  actor_id: null,
  action: "bootstrap_pengurus",
  target_table: "club_members",
  target_id: target.id,
  details: { email: emailArg },
});

if (logError) {
  console.error("Warning: failed to write admin_log:", logError.message);
}

console.log("Pengurus account linked.");
console.log(`Email: ${emailArg}`);
console.log(`Temporary password: ${tempPassword}`);
console.log("Sign in at /admin/login and change your password in /admin/akun.");
