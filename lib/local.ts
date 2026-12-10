"use client";
export type Recent = { key: string; name: string; at: number; id?: string };

const RECENT = "mp.recent";
const NAME = "mp.myname";

export function readRecent(): Recent[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(RECENT) || "[]"); } catch { return []; }
}
/** Any visit (link or password) remembers the production on this device, so the next visit is one tap. */
export function rememberProject(key: string, name: string, id?: string) {
  const list = readRecent();
  const prev = list.find((r) => r.key === key);
  const rest = list.filter((r) => r.key !== key);
  rest.unshift({ key, name, at: Date.now(), id: id || prev?.id });
  localStorage.setItem(RECENT, JSON.stringify(rest.slice(0, 30)));
}
export function forgetProject(key: string) {
  localStorage.setItem(RECENT, JSON.stringify(readRecent().filter((r) => r.key !== key)));
}
export const myName = () => (typeof window === "undefined" ? "" : localStorage.getItem(NAME) || "");
export const setMyName = (n: string) => localStorage.setItem(NAME, n.trim());
