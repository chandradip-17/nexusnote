import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";

/** A Supabase client bound to the caller's session, or null when Supabase is not configured. */
export async function serverSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  const jar = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) jar.set(name, value, options);
        } catch {
          // Read-only in some contexts. src/proxy.ts refreshes the session instead.
        }
      },
    },
  });
}
