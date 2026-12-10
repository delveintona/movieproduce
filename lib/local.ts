"use client";
export type Recent = { key: string; name: string; at: number };

const RECENT = "mp.recent";
const NAME = "mp.myname";

export function readRecent(): Recent[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(RECENT) || "[]"); } catch { return []; }
}
export function rememberProject(key: string, name: string) {
  const list = readRecent().filter((r) => r.key !== key);
  list.unshift({ key, name, at: Date.now() });
  localStorage.setItem(RECENT, JSON.stringify(list.slice(0, 12)));
}
export function forgetProject(key: string) {
  localStorage.setItem(RECENT, JSON.stringify(readRecent().filter((r) => r.key !== key)));
}
export const myName = () => (typeof window === "undefined" ? "" : localStorage.getItem(NAME) || "");
export const setMyName = (n: string) => localStorage.setItem(NAME, n.trim());
