import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { longMap } from "@/lib/maplink";

export const runtime = "nodejs";

/** /m/<code> → the map for the place saved under that code. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,12}$/.test(code)) return NextResponse.redirect(new URL("/", req.url));
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data } = await db.rpc("map_link_query", { p_code: code });
  if (typeof data !== "string" || !data) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.redirect(longMap(data), { status: 302, headers: { "cache-control": "public, max-age=86400" } });
}
