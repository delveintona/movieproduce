import { NextResponse } from "next/server";
import type { Nearby, Place } from "@/lib/nearby";
import { MIN_RATING } from "@/lib/nearby";
import { crewFit, rankCrewFood } from "@/lib/crewfood";

export const runtime = "nodejs";

const KAKAO = "https://dapi.kakao.com/v2/local/search";
const FOOD_RADIUS = 800;
const STORE_RADIUS = 500;

async function kakao(path: string, params: Record<string, string>, key: string) {
  const res = await fetch(`${KAKAO}/${path}?${new URLSearchParams(params)}`, { headers: { Authorization: `KakaoAK ${key}` } });
  if (!res.ok) throw new Error(`kakao ${res.status} ${(await res.text()).slice(0, 160)}`);
  return res.json();
}

type At = { lat: number; lng: number };

async function locateKakao(address: string, name: string, key: string): Promise<At | null> {
  if (address) {
    const a = await kakao("address.json", { query: address, size: "1" }, key);
    if (a.documents?.[0]) return { lng: Number(a.documents[0].x), lat: Number(a.documents[0].y) };
  }
  for (const q of [address, name, `${name} ${address}`].filter(Boolean)) {
    const k = await kakao("keyword.json", { query: q, size: "1" }, key);
    if (k.documents?.[0]) return { lng: Number(k.documents[0].x), lat: Number(k.documents[0].y) };
  }
  return null;
}

async function locateGoogle(address: string, name: string, key: string): Promise<At | null> {
  const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
    method: "POST",
    headers: { "content-type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": "places.location" },
    body: JSON.stringify({ textQuery: [name, address].filter(Boolean).join(" "), languageCode: "ko", regionCode: "KR", pageSize: 1 }),
  });
  if (!res.ok) throw new Error(`google ${res.status}`);
  const j = await res.json();
  const l = j.places?.[0]?.location;
  return l ? { lat: l.latitude, lng: l.longitude } : null;
}

const metres = (a: At, b: At) => {
  const r = 6371000, t = Math.PI / 180;
  const dLat = (b.lat - a.lat) * t, dLng = (b.lng - a.lng) * t;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * t) * Math.cos(b.lat * t) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * r * Math.asin(Math.sqrt(h)));
};

const FIELDS = ["displayName", "rating", "userRatingCount", "regularOpeningHours", "location", "googleMapsUri", "shortFormattedAddress", "primaryTypeDisplayName", "businessStatus", "nationalPhoneNumber"].map((f) => `places.${f}`).join(",");

async function googleNearby(at: At, types: string[], radius: number, key: string) {
  const res = await fetch("https://places.googleapis.com/v1/places:searchNearby", {
    method: "POST",
    headers: { "content-type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": FIELDS },
    body: JSON.stringify({
      includedTypes: types, maxResultCount: 20, rankPreference: "DISTANCE", languageCode: "ko", regionCode: "KR",
      locationRestriction: { circle: { center: { latitude: at.lat, longitude: at.lng }, radius } },
    }),
  });
  if (!res.ok) throw new Error(`google ${res.status}`);
  const j = await res.json();
  return ((j.places || []) as any[])
    .filter((p) => p.businessStatus !== "CLOSED_PERMANENTLY" && p.businessStatus !== "CLOSED_TEMPORARILY")
    .map((p): Place => ({
      name: p.displayName?.text || "",
      kind: p.primaryTypeDisplayName?.text,
      distance: p.location ? metres(at, { lat: p.location.latitude, lng: p.location.longitude }) : undefined,
      rating: p.rating, reviews: p.userRatingCount,
      periods: p.regularOpeningHours?.periods, hours: p.regularOpeningHours?.weekdayDescriptions,
      url: p.googleMapsUri, address: p.shortFormattedAddress, phone: p.nationalPhoneNumber,
    }))
    .filter((p) => p.name)
    .sort((a, b) => (a.distance ?? 1e9) - (b.distance ?? 1e9));
}

async function kakaoNearby(at: At, code: string, radius: number, size: number, key: string, pages = 1) {
  const docs: any[] = [];
  for (let page = 1; page <= pages; page++) {
    const r = await kakao("category.json", { category_group_code: code, x: String(at.lng), y: String(at.lat), radius: String(radius), sort: "distance", size: String(size), page: String(page) }, key);
    docs.push(...(r.documents || []));
    if (r.meta?.is_end) break;
  }
  return docs.map((d): Place & { category: string } => ({
    category: String(d.category_name || ""),
    name: d.place_name,
    kind: String(d.category_name || "").split(">").map((s: string) => s.trim()).filter(Boolean).slice(-1)[0],
    distance: d.distance ? Number(d.distance) : undefined,
    url: d.place_url || undefined, address: d.road_address_name || d.address_name || undefined, phone: d.phone || undefined,
  }));
}

export async function POST(req: Request) {
  let body: any;
  try { body = await req.json(); } catch { return NextResponse.json({ error: "잘못된 요청" }, { status: 400 }); }
  const address = String(body?.address || "").trim().slice(0, 200);
  const name = String(body?.name || "").trim().slice(0, 100);
  if (!address && !name) return NextResponse.json({ error: "주소나 장소 이름이 있어야 찾을 수 있어요." }, { status: 400 });

  const kakaoKey = process.env.KAKAO_REST_API_KEY;
  const googleKey = process.env.GOOGLE_MAPS_API_KEY;
  if (!kakaoKey && !googleKey) return NextResponse.json({ error: "주변 가게 찾기용 지도 키가 아직 없어요." }, { status: 503 });

  const steps: string[] = [];
  try {
    let at: At | null = null;
    if (kakaoKey) { try { at = await locateKakao(address, name, kakaoKey); } catch (e: any) { steps.push(String(e?.message || e)); } }
    if (!at && googleKey) { try { at = await locateGoogle(address, name, googleKey); } catch (e: any) { steps.push(String(e?.message || e)); } }
    if (!at) return NextResponse.json({ error: "지도에서 이 주소를 찾지 못했어요. 주소를 더 자세히 적어 주세요.", detail: steps }, { status: 404 });

    if (googleKey) {
      try {
        const [food, store] = await Promise.all([
          googleNearby(at, ["restaurant"], FOOD_RADIUS, googleKey),
          googleNearby(at, ["convenience_store"], STORE_RADIUS, googleKey),
        ]);
        const out: Nearby = { at: new Date().toISOString(), source: "google", food: food.filter((p) => (p.rating || 0) >= MIN_RATING).slice(0, 8), store: store.slice(0, 4) };
        return NextResponse.json(out);
      } catch (e: any) { steps.push(String(e?.message || e)); if (!kakaoKey) throw e; }
    }
    // Up to 45 restaurants nearby, then keep the ones that suit a crew's meal (see lib/crewfood.ts).
    const [all, storeRaw] = await Promise.all([kakaoNearby(at, "FD6", FOOD_RADIUS, 15, kakaoKey!, 3), kakaoNearby(at, "CS2", STORE_RADIUS, 4, kakaoKey!)]);
    const scored = all.filter((p) => !/구내식당/.test(`${p.category} ${p.name}`)).map((p) => ({ ...p, ...crewFit(p.category, p.name, p.phone) }));
    const food = rankCrewFood(scored, 6).map(({ category, tier, why, score, ...p }) => ({ ...p, ...(why ? { note: why } : {}) }));
    const store = storeRaw.map(({ category, ...p }) => p);
    const out: Nearby = { at: new Date().toISOString(), source: "kakao", rule: "crew", food, store };
    return NextResponse.json(out);
  } catch (e: any) {
    steps.push(String(e?.message || e));
    return NextResponse.json({ error: "주변 가게를 찾지 못했어요. 잠시 뒤 다시 해 주세요.", detail: steps }, { status: 502 });
  }
}
