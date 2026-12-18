import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { memberGreetingName } from "@/lib/petugas-types";

export type AdminLogItem = {
  id: number;
  at: string;
  actorName: string;
  action: string;
  targetTable: string | null;
  targetId: string | null;
  details: Record<string, unknown>;
};

type RawPersonRef = {
  full_name: string;
  nickname: string | null;
};

type RawActorRef = {
  id: string;
  people: RawPersonRef | RawPersonRef[] | null;
};

type RawLogRow = {
  id: number;
  at: string;
  action: string;
  target_table: string | null;
  target_id: string | null;
  details: unknown;
  actor: RawActorRef | RawActorRef[] | null;
};

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null;
  return value ?? null;
}

export async function writeAdminLog(entry: {
  actorId: string | null;
  action: string;
  targetTable?: string;
  targetId?: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  const { error } = await createAdminClient().from("admin_log").insert({
    actor_id: entry.actorId,
    action: entry.action,
    target_table: entry.targetTable ?? null,
    target_id: entry.targetId ?? null,
    details: entry.details ?? {},
  });

  if (error) {
    console.error("writeAdminLog failed", error);
    throw new Error(`Audit log write failed: ${error.message}`);
  }
}

function mapAdminLogRows(rows: RawLogRow[]): AdminLogItem[] {
  return rows.map((row) => {
    const actor = unwrapOne(row.actor);
    const person = actor ? unwrapOne(actor.people) : null;
    const actorName = person ? memberGreetingName(person) : "Sistem / Skrip";
    const details =
      row.details &&
      typeof row.details === "object" &&
      !Array.isArray(row.details)
        ? (row.details as Record<string, unknown>)
        : {};

    return {
      id: row.id,
      at: row.at,
      actorName,
      action: row.action,
      targetTable: row.target_table,
      targetId: row.target_id,
      details,
    };
  });
}

export async function listRecentAdminLogs(
  limit: number = 15,
): Promise<AdminLogItem[]> {
  const { data, error } = await createAdminClient()
    .from("admin_log")
    .select(
      "id, at, action, target_table, target_id, details, actor:club_members!actor_id(id, people(full_name, nickname))",
    )
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Admin log lookup failed: ${error.message}`);
  }

  return mapAdminLogRows((data ?? []) as RawLogRow[]);
}

export async function listRosterSyncLogs(
  limit: number = 10,
): Promise<AdminLogItem[]> {
  const { data, error } = await createAdminClient()
    .from("admin_log")
    .select(
      "id, at, action, target_table, target_id, details, actor:club_members!actor_id(id, people(full_name, nickname))",
    )
    .eq("action", "sync_roster")
    .order("at", { ascending: false })
    .order("id", { ascending: false })
    .limit(limit);

  if (error) {
    throw new Error(`Roster sync log lookup failed: ${error.message}`);
  }

  return mapAdminLogRows((data ?? []) as RawLogRow[]);
}
