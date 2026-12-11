/**
 * Which restaurants suit a film crew's meal break: quick to serve, cheap, fine for a big group, nothing anyone
 * would object to. Matched against Kakao's category path, e.g. "음식점 > 한식 > 해장국".
 */
const BEST = /기사식당|한식뷔페|뷔페,한식|백반|가정식|국밥|해장국|설렁탕|곰탕|감자탕|순대|칼국수|국수|냉면|김밥|분식|도시락|덮밥|비빔밥|죽|돈까스|돈가스|중국요리|중식|짜장|찌개|두부/;
const GOOD = /한식|우동|라멘|소바|일본식라면|쌀국수|베트남|햄버거|샌드위치|푸드코트|패스트푸드|카레|오므라이스|수제비|만두/;
const SKIP = /술집|호프|요리주점|포장마차|이자카야|(?:^|[\s>,])바(?:$|[\s,])|와인|칵테일|카페|커피|간식|제과|베이커리|디저트|아이스크림|떡(?!볶이|국|만두)|한과|빙수|도넛|치킨|육류|고기|갈비|삼겹|곱창|막창|양꼬치|스테이크|(?:^|[\s>,])회(?:$|[\s,])|횟집|해산물|조개|장어|복어|오마카세|코스|파인다이닝|이탈리안|프랑스|사철탕|영양탕|보신|뷔페(?!,한식)/;

export type CrewPick = { tier: 2 | 1 | 0 | -1; why: string };

export function crewFit(category: string, name = ""): CrewPick {
  const path = category.replace(/^음식점\s*>\s*/, "");
  const text = `${path} ${name}`;
  if (/한식뷔페|기사식당/.test(text)) return { tier: 2, why: "빠르고 단체 무난" };
  if (SKIP.test(path)) return { tier: -1, why: "" };
  if (BEST.test(text)) return { tier: 2, why: "빠르고 단체 무난" };
  if (GOOD.test(text)) return { tier: 1, why: "" };
  return { tier: 0, why: "" };
}

/** Best tier first; within a tier, nearer first. Over a 10-minute walk only if nothing closer fits. */
export function rankCrewFood<T extends { distance?: number; tier: number }>(list: T[], max = 6): T[] {
  const ok = list.filter((p) => p.tier >= 0);
  const near = ok.filter((p) => (p.distance ?? 0) <= 700);
  const pool = near.filter((p) => p.tier > 0).length >= 3 ? near : ok;
  return [...pool].sort((a, b) => b.tier - a.tier || (a.distance ?? 1e9) - (b.distance ?? 1e9)).slice(0, max);
}
