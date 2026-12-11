import { longMap } from "./maplink";

/** Server only: turns a place name and/or address into the best Kakao Map link. */
const REGION = /(서울|부산|대구|인천|광주|대전|울산|세종|경기|강원|충북|충남|충청|전북|전남|전라|경북|경남|경상|제주)/;

/** "김포 아파트 경기 김포시 … 수기로 136 211동 303호" → name "김포 아파트", address "경기 김포시 … 수기로 136". */
export function splitQuery(q: string) {
  const m = q.match(REGION);
  if (!m || m.index === undefined) return { name: q, address: "" };
  return { name: q.slice(0, m.index).trim(), address: q.slice(m.index).trim() };
}

/** Road or lot address without the building/unit tail, which Kakao's address search does not accept. */
const coreAddress = (a: string) => a.match(/^.*?(?:로|길)\s*\d+(?:-\d+)?|^.*?(?:동|리|가)\s*\d+(?:-\d+)?/)?.[0] || a;

async function kakao(path: string, query: string, key: string) {
  const res = await fetch(`https://dapi.kakao.com/v2/local/search/${path}?${new URLSearchParams({ query, size: "1" })}`, { headers: { Authorization: `KakaoAK ${key}` } });
  if (!res.ok) return null;
  return (await res.json()).documents?.[0] || null;
}

/** Words that only describe a spot ("근처", "앞", stop numbers) and confuse the place search. */
const tidy = (s: string) => s.replace(/정류장\s*번호\s*[\d-]+/g, "").replace(/[,()]/g, " ").replace(/\b(근처|앞|옆|부근|일대)\b/g, " ").replace(/\s+/g, " ").trim();

export async function resolveMap(name: string, address: string) {
  name = name.trim(); address = address.trim();
  const key = process.env.KAKAO_REST_API_KEY;
  if (key) {
    try {
      // 1. A real address: pin it exactly.
      if (REGION.test(address)) {
        const a = await kakao("address.json", coreAddress(address.slice(address.search(REGION))), key);
        if (a) return `https://map.kakao.com/link/map/${encodeURIComponent(name || address)},${a.y},${a.x}`;
      }
      // 2. Otherwise find the place by name (and the address words, if they help).
      const tries = [`${name} ${address}`, name, tidy(name), tidy(address), tidy(`${name} ${address}`)]
        .map((s) => s.trim()).filter((s, i, all) => s && all.indexOf(s) === i);
      for (const q of tries) {
        const k = await kakao("keyword.json", q, key);
        if (k?.place_url) return String(k.place_url).replace(/^http:\/\//, "https://");
      }
    } catch {}
  }
  return longMap(tidy(name) || tidy(address) || name || address);
}
