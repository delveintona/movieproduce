"use client";
/** Who is looking: typed once per link on this device, stamped on every script and storyboard page. */
export type Viewer = { name: string; dept: string };

const keyOf = (linkKey: string) => `mp.viewer.${linkKey}`;

export function readViewer(linkKey: string): Viewer | null {
  if (typeof window === "undefined") return null;
  try { const v = JSON.parse(localStorage.getItem(keyOf(linkKey)) || "null"); return v?.name && v?.dept ? v : null; } catch { return null; }
}
export function saveViewer(linkKey: string, v: Viewer | null) {
  if (v) localStorage.setItem(keyOf(linkKey), JSON.stringify({ name: v.name.trim(), dept: v.dept }));
  else localStorage.removeItem(keyOf(linkKey));
}
/** Headers cannot carry Korean, so the name travels base64-encoded (UTF-8). */
export const viewerHeader = (name: string) => btoa(String.fromCharCode(...new TextEncoder().encode(name.trim())));

export const watermarkText = (v: Viewer) => {
  const d = new Date();
  return `${v.name} ${v.dept} ${d.getFullYear()}.${d.getMonth() + 1}.${d.getDate()} 외부 유출 금지`;
};

/** Jobs as people say them on set; the value is the contacts department. */
export const JOBS: { label: string; dept: string }[] = [
  { label: "연출", dept: "연출부" }, { label: "제작", dept: "제작부" }, { label: "촬영", dept: "촬영부" },
  { label: "조명", dept: "조명부" }, { label: "동시녹음", dept: "동시녹음" }, { label: "미술", dept: "미술부" },
  { label: "분장·의상", dept: "분장·의상" }, { label: "배우", dept: "배우" }, { label: "기타", dept: "기타" },
];
