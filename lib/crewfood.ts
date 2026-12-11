/**
 * Which restaurants suit a film crew's meal break: quick to serve, cheap, fine for a big group, nothing anyone
 * would object to. Matched against Kakao's category path, e.g. "음식점 > 한식 > 해장국".
 */
const BEST = /기사식당|한식뷔페|뷔페,한식|백반|가정식|국밥|해장국|설렁탕|곰탕|감자탕|순대|칼국수|국수|냉면|김밥|분식|도시락|덮밥|비빔밥|죽|돈까스|돈가스|중국요리|중식|짜장|찌개|두부/;
const GOOD = /한식|우동|라멘|소바|일본식라면|쌀국수|베트남|햄버거|샌드위치|푸드코트|패스트푸드|카레|오므라이스|수제비|만두/;
const SKIP = /술집|호프|요리주점|포장마차|이자카야|(?:^|[\s>,])바(?:$|[\s,])|와인|칵테일|카페|커피|간식|제과|베이커리|디저트|아이스크림|떡(?!볶이|국|만두)|한과|빙수|도넛|치킨|육류|고기|갈비|삼겹|곱창|막창|양꼬치|스테이크|(?:^|[\s>,])회(?:$|[\s,])|횟집|해산물|조개|장어|복어|오마카세|코스|파인다이닝|이탈리안|프랑스|사철탕|영양탕|보신|뷔페(?!,한식)/;

/** Names that usually mean an old, run-down or drinking-first place. */
const SHABBY = /옛날|실비|주막|포차|대폿|선술|목로|막걸리|노포/;

export type CrewPick = { tier: 2 | 1 | 0 | -1; why: string; score: number };

/**
 * Within a tier: chain stores first (usually newer and cleaner; Kakao ends their category with the brand,
 * which also appears in the name), then places with a listed phone number.
 */
function polish(category: string, name: string, phone?: string) {
  const parts = category.split(">").map((s) => s.trim()).filter(Boolean);
  const brand = parts[parts.length - 1] || "";
  // The last part is a brand only when it is not a food type itself ("해장국" is a type, "33떡볶이" a brand).
  const isType = parts.length < 4 && (BEST.test(brand) || GOOD.test(brand) || SKIP.test(brand) || parts.length < 3);
  const chain = !isType && brand.length >= 2 && name.replace(/\s/g, "").includes(brand.replace(/\s/g, ""));
  return (chain ? 4 : 0) + (phone ? 1 : 0);
}

export function crewFit(category: string, name = "", phone?: string): CrewPick {
  const path = category.replace(/^음식점\s*>\s*/, "");
  const text = `${path} ${name}`;
  const pick = (tier: CrewPick["tier"], why = ""): CrewPick => ({ tier, why, score: tier < 0 ? -1 : tier * 10 + polish(category, name, phone) });
  if (SHABBY.test(name) || /스테이크|아이스크림|카페|커피|cafe|coffee/i.test(name.replace(/비빔밥cafe/i, ""))) return pick(-1);
  if (/한식뷔페|기사식당/.test(text)) return pick(2, "빠르고 단체 무난");
  if (SKIP.test(path)) return pick(-1);
  if (BEST.test(text)) return pick(2, "빠르고 단체 무난");
  if (GOOD.test(text)) return pick(1);
  return pick(0);
}

/** The food type in Kakao's path: "음식점 > 분식 > 떡볶이 > 33떡볶이" → "떡볶이". */
const foodType = (category: string) => { const p = category.split(">").map((s) => s.trim()).filter(Boolean); return p[2] || p[1] || ""; };

/**
 * Best score first (tier, then chain, then phone); then nearer. Over a 10-minute walk only if nothing closer fits.
 * One place per food type, so the list offers a choice (not three 떡볶이 shops).
 */
export function rankCrewFood<T extends { distance?: number; tier: number; score: number; category: string }>(list: T[], max = 6): T[] {
  const ok = list.filter((p) => p.tier >= 0);
  const near = ok.filter((p) => (p.distance ?? 0) <= 700);
  const pool = near.filter((p) => p.tier > 0).length >= 3 ? near : ok;
  const seen = new Set<string>();
  const out: T[] = [];
  for (const p of [...pool].sort((a, b) => b.score - a.score || (a.distance ?? 1e9) - (b.distance ?? 1e9))) {
    const t = foodType(p.category);
    if (t && seen.has(t)) continue;
    seen.add(t); out.push(p);
    if (out.length >= max) break;
  }
  return out;
}
