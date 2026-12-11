"use client";
/** Who is looking: typed once per link on this device, stamped on every script and storyboard page. */
export type Viewer = { name: string; dept: string };

const keyOf = (linkKey: string) => `mp.viewer.${linkKey}`;

export function readViewer(linkKey: string): Viewer | null {
  if (typeof window === "undefined") return null;
  try { const v = JSON.parse(localStorage.getItem(keyOf(linkKey)) || "null"); return v?.name ? { name: v.name, dept: v.dept || "" } : null; } catch { return null; }
}
export function saveViewer(linkKey: string, v: Viewer | null) {
  if (v) localStorage.setItem(keyOf(linkKey), JSON.stringify({ name: v.name.trim(), dept: v.dept }));
  else localStorage.removeItem(keyOf(linkKey));
}
/** Headers cannot carry Korean, so the name travels base64-encoded (UTF-8). */
export const viewerHeader = (name: string) => btoa(String.fromCharCode(...new TextEncoder().encode(name.trim())));

export const watermarkText = (v: Viewer) => {
  const d = new Date();
  return `${[v.name, v.dept].filter(Boolean).join(" ")} ${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} 외부 유출 금지`;
};

