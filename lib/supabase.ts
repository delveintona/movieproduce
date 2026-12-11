import { createClient, SupabaseClient } from "@supabase/supabase-js";

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const cache = new Map<string, SupabaseClient>();

/** A client that carries the production's access key; RLS only shows that production's rows. */
export function projectClient(accessKey: string): SupabaseClient {
  const hit = cache.get(accessKey);
  if (hit) return hit;
  const c = createClient(URL, KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "x-project-key": accessKey } },
  });
  cache.set(accessKey, c);
  return c;
}

export const publicClient = () =>
  createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });

/** Read-only client for the actor link: only the actor RPCs and the script files answer to this key. */
export const actorClient = (actorKey: string, viewer?: string) =>
  createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { "x-actor-key": actorKey, ...(viewer ? { "x-viewer": viewer } : {}) } } });
