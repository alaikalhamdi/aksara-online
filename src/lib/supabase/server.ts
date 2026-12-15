import "server-only";
import { createServerClient } from "@supabase/ssr";
import { io } from "next/cache";
import { cookies } from "next/headers";
import { publicEnv } from "@/lib/env";

/**
 * Supabase client for Server Components, Server Actions and Route Handlers.
 * Acts as the current visitor (publishable key + their session cookie), so RLS applies.
 * Reads cookies, so any component that calls it must render inside <Suspense>.
 */
export async function createClient() {
  // Prevent runtime prefetch prerendering from running before auth-js reads Date.now().
  await io();
  const { supabaseUrl, supabasePublishableKey } = publicEnv();
  const cookieStore = await cookies();

  return createServerClient(supabaseUrl, supabasePublishableKey, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          cookiesToSet.forEach(({ name, value, options }) =>
            cookieStore.set(name, value, options),
          );
        } catch {
          // Called from a Server Component, where cookies are read-only.
          // Safe to ignore once a proxy refreshes sessions (see docs/architecture.md).
        }
      },
    },
  });
}
