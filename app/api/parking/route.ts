import { NextResponse } from "next/server";

export const runtime = "nodejs";

type Spot = { name: string; address?: string; distance?: number; phone?: string; url?: string; note?: string };

const KAKAO = "https://dapi.kakao.com/v2/local/search";

async function kakao(path: string, params: Record<string, string>, key: string) {
  const res = await fetch(`${KAKAO}/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `KakaoAK ${key}` } });
  if (!res.ok) throw new Error(`kakao ${res.status}`);
  return res.json();
}

/** Finds the spot on the map: the address first, then the place name as a keyword. */
async function locate(query: string, name: string, key: string) {
  if (query) {
    const a = await kakao("address.json", { query, size: "1" }, key);
    if (a.documents?.[0]) return { x: a.documents[0].x, y: a.documents[0].y };
  }
  for (const q of [query, name, `${name} ${query}`].filter(Boolean)) {
    const k = await kakao("keyword.json", { query: q, size: "1" }, key);
    if (k.documents?.[0]) return { x: k.documents[0].x, y: k.documents[0].y };
  }
  return null;
}

async function viaKakao(query: string, name: string, key: string): Promise<Spot[] | null> {
  const at = await locate(query, name, key);
  if (!at) return null;
  const r = await kakao("category.json", { category_group_code: "PK6", x: at.x, y: at.y, radius: "2000", sort: "distance", size: "6" }, key);
  return (r.documents || []).map((d: any) => ({
    name: d.place_name,
    address: d.road_address_name || d.address_name || "",
    distance: d.distance ? Number(d.distance) : undefined,
    phone: d.phone || "",
    url: d.place_url || "",
  }));
}

async function viaGemini(query: string, name: string, key: string): Promise<Spot[] | null> {
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const prompt = `영화 촬영 로케이션 "${name}" (주소: ${query || "모름"}) 근처에서 승합차·차량을 세울 수 있는 주차장을 웹에서 찾아라.
가까운 순서로 최대 5곳. 실제로 있는 곳만, 지어내지 마라. 공영·무료 여부나 요금, 운영시간을 알면 note에 짧게.
distance는 로케이션에서의 대략적인 거리(미터, 숫자). 모르면 0.
반드시 JSON 배열만 출력: [{"name":"","address":"","distance":0,"note":""}]`;
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], tools: [{ google_search: {} }], generationConfig: { temperature: 0.1 } }),
  });
  if (!res.ok) { console.error("gemini parking", res.status, (await res.text()).slice(0, 300)); throw new Error("gemini"); }
  const j = await res.json();
  const out: string = j?.candidates?.[0]?.content?.parts?.map((p: any) => p.text || "").join("") || "";
  const m = out.match(/\[[\s\S]*\]/);
  if (!m) return null;
  const list = JSON.parse(m[0]);
  if (!Array.isArray(list)) return null;
  return list.filter((s: any) => s?.name).slice(0, 5).map((s: any) => ({
    name: String(s.name), address: String(s.address || ""), distance: Number(s.distance) || undefined, note: String(s.note || ""),
  }));
}

export async function POST(req: Request) {
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "잘못된 요청" }, { status: 400 }); }
  const query = String(body?.address || "").trim().slice(0, 200);
  const name = String(body?.name || "").trim().slice(0, 100);
  if (!query && !name) return NextResponse.json({ error: "주소나 장소 이름이 있어야 찾을 수 있어요." }, { status: 400 });

  const kakaoKey = process.env.KAKAO_REST_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  if (!kakaoKey && !geminiKey) return NextResponse.json({ error: "주차장 찾기용 키가 아직 없어요. 관리자에게 KAKAO_REST_API_KEY나 GEMINI_API_KEY를 요청하세요." }, { status: 503 });

  try {
    if (kakaoKey) {
      const spots = await viaKakao(query, name, kakaoKey);
      if (spots) return NextResponse.json({ data: spots, source: "kakao" });
      if (!geminiKey) return NextResponse.json({ error: "지도에서 이 주소를 찾지 못했어요. 주소를 더 자세히 적어 주세요." }, { status: 404 });
    }
    const spots = await viaGemini(query, name, geminiKey!);
    if (!spots) return NextResponse.json({ error: "주차장을 찾지 못했어요." }, { status: 404 });
    return NextResponse.json({ data: spots, source: "ai" });
  } catch {
    return NextResponse.json({ error: "주차장을 찾지 못했어요. 잠시 뒤 다시 해 주세요." }, { status: 502 });
  }
}
