import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { longMap } from "@/lib/maplink";

export const runtime = "nodejs";

const REGION = /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|충청|전북|전남|전라|경북|경남|경상|제주)/;

/** "김포 아파트 경기 김포시 … 수기로 136 211동 303호" → name "김포 아파트", address "경기 김포시 … 수기로 136". */
function split(q: string) {
  const m = q.match(REGION);
  if (!m || m.index === undefined) return { name: q, address: "" };
  const address = q.slice(m.index).trim();
  const short = address.match(/^.*?(?:로|길)\s*\d+(?:-\d+)?|^.*?(?:동|리|가)\s*\d+(?:-\d+)?/)?.[0] || address;
  return { name: q.slice(0, m.index).trim(), address: short };
}

async function kakao(path: string, query: string, key: string) {
  const res = await fetch(`https://dapi.kakao.com/v2/local/search/${path}?${new URLSearchParams({ query, size: "1" })}`, { headers: { Authorization: `KakaoAK ${key}` } });
  if (!res.ok) return null;
  return (await res.json()).documents?.[0] || null;
}

/** Where to send the tap: a pin on Kakao Map at the place, or a Kakao Map search when it cannot be pinned. */
async function target(q: string) {
  const key = process.env.KAKAO_REST_API_KEY;
  const { name, address } = split(q);
  if (key) {
    try {
      if (address) {
        const a = await kakao("address.json", address, key);
        if (a) return `https://map.kakao.com/link/map/${encodeURIComponent(name || address)},${a.y},${a.x}`;
      }
      const k = await kakao("keyword.json", q, key) || (name && address ? await kakao("keyword.json", name, key) : null);
      if (k?.place_url) return String(k.place_url).replace(/^http:\/\//, "https://");
    } catch {}
  }
  return longMap(address || q);
}

/** /m/<code> → the map for the place saved under that code. */
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  if (!/^[A-Za-z0-9]{4,12}$/.test(code)) return NextResponse.redirect(new URL("/", req.url));
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false } });
  const { data } = await db.rpc("map_link_query", { p_code: code });
  if (typeof data !== "string" || !data) return NextResponse.redirect(new URL("/", req.url));
  return NextResponse.redirect(await target(data), { status: 302, headers: { "cache-control": "public, max-age=86400" } });
}
