/** Opening hours as Google sends them: day 0 = Sunday. A period with no close is open around the clock. */
export type Period = { open: { day: number; hour: number; minute: number }; close?: { day: number; hour: number; minute: number } };
export type Place = {
  name: string; kind?: string; distance?: number; rating?: number; reviews?: number;
  periods?: Period[]; hours?: string[]; url?: string; address?: string; phone?: string; note?: string;
};
export type Nearby = { at: string; source: "google" | "kakao"; rule?: "crew"; food: Place[]; store: Place[] };

/** Minimum star rating for a restaurant to be listed. */
export const MIN_RATING = 4;
/** Re-check nearby places after this many days. */
export const NEARBY_MAX_AGE_DAYS = 14;

export async function findNearby(address: string, name: string): Promise<{ data?: Nearby; error?: string }> {
  try {
    const res = await fetch("/api/nearby", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, name }) });
    const j = await res.json();
    if (!res.ok) return { error: j.error || "주변 가게를 찾지 못했어요." };
    return { data: j };
  } catch {
    return { error: "인터넷 연결을 확인해 주세요" };
  }
}

/** Korea time as minutes since Sunday 00:00. */
function weekMinutes(d: Date) {
  const k = new Date(d.getTime() + (9 * 60 + d.getTimezoneOffset()) * 60000);
  return k.getDay() * 1440 + k.getHours() * 60 + k.getMinutes();
}

/** true / false when hours are known, undefined when not. */
export function openAt(p: Place, d = new Date()): boolean | undefined {
  if (!p.periods?.length) return undefined;
  const now = weekMinutes(d);
  for (const x of p.periods) {
    if (!x.close) return true;
    const o = x.open.day * 1440 + x.open.hour * 60 + x.open.minute;
    let c = x.close.day * 1440 + x.close.hour * 60 + x.close.minute;
    if (c <= o) c += 7 * 1440;
    if ((now >= o && now < c) || (now + 7 * 1440 >= o && now + 7 * 1440 < c)) return true;
  }
  return false;
}

/** Today's hours line from Google ("월요일: 오전 10:00~오후 9:00" → "오전 10:00~오후 9:00"). */
export function todayHours(p: Place, d = new Date()) {
  if (!p.hours?.length) return "";
  const k = new Date(d.getTime() + (9 * 60 + d.getTimezoneOffset()) * 60000);
  const line = p.hours[(k.getDay() + 6) % 7] || ""; // Google lists Monday first
  return line.replace(/^[^:]+:\s*/, "");
}

export const isStale = (n?: Nearby | null) => !n || (n.source === "kakao" && n.rule !== "crew") || Date.now() - new Date(n.at).getTime() > NEARBY_MAX_AGE_DAYS * 86400000;
