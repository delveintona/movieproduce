import { publicClient } from "./supabase";

/** Kakao Map search for a place or address, used when no short link is available. */
export const longMap = (q: string) => `https://map.kakao.com/link/search/${encodeURIComponent(q.trim())}`;

/** Kakao place pages come as http://; open them over https. */
export const secure = (u?: string) => (u ? u.replace(/^http:\/\//, "https://") : u);

const memo = new Map<string, string>();
const id = (key: string, q: string) => `mp.m.${key}.${q.trim()}`;

/**
 * A short map link for pasting into a group chat: https://calltime-film.vercel.app/m/6Kquaz
 * (a map address with Korean in it turns into %EC%84%9C…). Falls back to the long link when offline.
 */
export async function shortMap(key: string, q: string): Promise<string> {
  const query = q.trim();
  if (!query) return "";
  const k = id(key, query);
  const hit = memo.get(k) || (typeof window !== "undefined" ? localStorage.getItem(k) : null);
  if (hit) return hit;
  try {
    const { data } = await publicClient().rpc("make_map_link", { p_key: key, p_query: query });
    if (typeof data === "string" && data) {
      const url = `${location.origin}/m/${data}`;
      memo.set(k, url);
      try { localStorage.setItem(k, url); } catch {}
      return url;
    }
  } catch {}
  return longMap(query);
}

/** Short links for many places at once, in the same order. */
export const shortMaps = (key: string, qs: string[]) => Promise.all(qs.map((q) => shortMap(key, q)));

/** In-app 지도 button: the server finds the place by name or address and opens Kakao Map there. */
export const goMap = (name: string, address?: string | null) =>
  `/go?${new URLSearchParams({ n: name || "", ...(address ? { a: address } : {}) })}`;
