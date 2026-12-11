export type ParkingSpot = { name: string; address?: string; distance?: number; phone?: string; url?: string; note?: string; chosen?: boolean };

/** Asks the server for parking near a place. Kakao when its key is set, otherwise Gemini web search. */
export async function findParking(address: string, name: string): Promise<{ data?: ParkingSpot[]; source?: string; error?: string }> {
  try {
    const res = await fetch("/api/parking", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ address, name }) });
    const j = await res.json();
    if (!res.ok) return { error: j.error || "주차장을 찾지 못했어요." };
    return { data: j.data || [], source: j.source };
  } catch {
    return { error: "인터넷 연결을 확인해 주세요" };
  }
}

/** "120m, 걸어서 2분" — people read walking time faster than metres. */
export function distanceLabel(m?: number) {
  if (!m) return "";
  const walk = Math.max(1, Math.round(m / 67));
  const d = m >= 1000 ? `${(m / 1000).toFixed(1)}km` : `${m}m`;
  return walk <= 20 ? `${d}, 걸어서 ${walk}분` : d;
}

export const spotQuery = (s: ParkingSpot) => (s.address ? `${s.name} ${s.address}` : s.name);
export const spotMapUrl = (s: ParkingSpot) => (s.url ? s.url.replace(/^http:\/\//, "https://") : `https://map.kakao.com/link/search/${encodeURIComponent(s.address || s.name)}`);

/** One line for the call sheet and the actor page. */
export const parkingLine = (s: ParkingSpot) => [s.name, distanceLabel(s.distance) && `(${distanceLabel(s.distance)})`, s.note].filter(Boolean).join(" ");

/** How many parking spots a location shows: the confirmed one first, then the nearest. */
export const MAX_SPOTS = 2;

/** The confirmed spot first, then the rest by distance. */
export const orderedSpots = (spots?: ParkingSpot[] | null) => [...(spots || [])].sort((a, b) => Number(!!b.chosen) - Number(!!a.chosen));
