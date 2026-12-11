import { NextResponse } from "next/server";
import { resolveMap } from "@/lib/mapresolve";

export const runtime = "nodejs";

/** /go?n=<place name>&a=<address> → Kakao Map, pinned at the place when it can be found. Used by the 지도 buttons. */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const name = (u.searchParams.get("n") || "").slice(0, 100);
  const address = (u.searchParams.get("a") || "").slice(0, 200);
  if (!name && !address) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.redirect(await resolveMap(name, address), { status: 302, headers: { "cache-control": "public, max-age=86400" } });
}
