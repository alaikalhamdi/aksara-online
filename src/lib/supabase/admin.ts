import "server-only";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/lib/env";

/**
 * Privileged client using the secret key. It BYPASSES Row Level Security.
 * Server-only. Use it only inside Server Actions / Route Handlers that have
 * already validated their input, and never pass its results to the client unfiltered.
 */
export function createAdminClient() {
  const { supabaseUrl } = publicEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("Missing environment variable SUPABASE_SECRET_KEY.");
  }
  return createSupabaseClient(supabaseUrl, secretKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
