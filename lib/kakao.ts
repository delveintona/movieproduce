"use client";
import type { DayData, EventItem } from "./types";
import { koDate } from "./schedule";

/* ---------- Phone calendar (.ics) ---------- */

export type CalItem = { uid: string; title: string; date: string; start?: string | null; end?: string | null; place?: string | null; note?: string | null };

const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/\n/g, "\\n").replace(/[,;]/g, (m) => `\\${m}`);
const stamp = (date: string, time: string) => `${date.replace(/-/g, "")}T${time.replace(":", "")}00`;
const addHours = (date: string, time: string, h: number) => {
  const [y, m, d] = date.split("-").map(Number); const [hh, mm] = time.split(":").map(Number);
  const t = new Date(y, m - 1, d, hh + h, mm);
  return `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, "0")}${String(t.getDate()).padStart(2, "0")}T${String(t.getHours()).padStart(2, "0")}${String(t.getMinutes()).padStart(2, "0")}00`;
};
const nextDay = (date: string) => { const [y, m, d] = date.split("-").map(Number); const t = new Date(y, m - 1, d + 1); return `${t.getFullYear()}${String(t.getMonth() + 1).padStart(2, "0")}${String(t.getDate()).padStart(2, "0")}`; };
/** Lines longer than 75 bytes must be folded, or some calendars drop the event. */
const fold = (line: string) => { const out: string[] = []; let cur = ""; for (const ch of line) { if (new TextEncoder().encode(cur + ch).length > 73) { out.push(cur); cur = " " + ch; } else cur += ch; } out.push(cur); return out.join("\r\n"); };

export function icsText(calName: string, items: CalItem[]) {
  const now = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+/, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//calltime//ko", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", `X-WR-CALNAME:${esc(calName)}`, "X-WR-TIMEZONE:Asia/Seoul"];
  for (const it of items.filter((i) => i.date)) {
    lines.push("BEGIN:VEVENT", `UID:${it.uid}@calltime`, `DTSTAMP:${now}`, `SUMMARY:${esc(it.title)}`);
    if (it.start) {
      lines.push(`DTSTART;TZID=Asia/Seoul:${stamp(it.date, it.start)}`);
      lines.push(`DTEND;TZID=Asia/Seoul:${it.end ? stamp(it.date, it.end) : addHours(it.date, it.start, 2)}`);
      lines.push("BEGIN:VALARM", "TRIGGER:-PT2H", "ACTION:DISPLAY", `DESCRIPTION:${esc(it.title)}`, "END:VALARM");
    } else {
      lines.push(`DTSTART;VALUE=DATE:${it.date.replace(/-/g, "")}`, `DTEND;VALUE=DATE:${nextDay(it.date)}`);
    }
    if (it.place) lines.push(`LOCATION:${esc(it.place)}`);
    if (it.note) lines.push(`DESCRIPTION:${esc(it.note)}`);
    lines.push("END:VEVENT");
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n");
}

/** Hands the file to the phone: iPhone opens "캘린더에 추가", Android and PCs open it with the calendar app. */
export function saveIcs(fileName: string, calName: string, items: CalItem[]) {
  const blob = new Blob([icsText(calName, items)], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = `${fileName.replace(/[\\/:*?"<>|]/g, "")}.ics`;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** One event straight into Google Calendar, for Android phones that do not open .ics files. */
export function googleCalUrl(it: CalItem) {
  const dates = it.start ? `${stamp(it.date, it.start)}/${it.end ? stamp(it.date, it.end) : addHours(it.date, it.start, 2)}` : `${it.date.replace(/-/g, "")}/${nextDay(it.date)}`;
  const q = new URLSearchParams({ action: "TEMPLATE", text: it.title, dates, ctz: "Asia/Seoul" });
  if (it.place) q.set("location", it.place);
  if (it.note) q.set("details", it.note);
  return `https://calendar.google.com/calendar/render?${q}`;
}

export const eventToCal = (project: string, e: EventItem): CalItem => ({ uid: `ev-${e.id}`, title: `[${project}] ${e.title}`, date: e.date, start: e.start_time, end: e.end_time, place: e.place, note: e.note });
export const dayToCal = (project: string, day: { id?: string; day_no: number; date: string | null }, d: DayData = {}): CalItem => ({
  uid: `day-${day.id || day.day_no}`, title: `[${project}] ${day.day_no}회차 촬영`, date: day.date || "", start: d.call_time || null, end: d.wrap || null,
  place: d.assembly_address || d.assembly || null, note: [d.title, d.call_time && `콜타임 ${d.call_time}`, d.assembly && `집합 ${d.assembly}`].filter(Boolean).join("\n"),
});

/* ---------- Text for the group chat ---------- */

const hm = (t?: string | null) => (t ? t.slice(0, 5) : "");

export function eventLine(e: EventItem) {
  return [hm(e.start_time) || "종일", e.title, e.place ? `@ ${e.place}` : ""].filter(Boolean).join(" ");
}

export function eventsText(project: string, title: string, list: EventItem[], shoots: { day_no: number; date: string | null }[] = []) {
  const dates = Array.from(new Set([...list.map((e) => e.date), ...shoots.map((s) => s.date || "")].filter(Boolean))).sort();
  const lines = [`[${project}] ${title}`];
  for (const d of dates) {
    lines.push("", `■ ${koDate(d)}`);
    shoots.filter((s) => s.date === d).forEach((s) => lines.push(`- ${s.day_no}회차 촬영`));
    list.filter((e) => e.date === d).forEach((e) => lines.push(`- ${eventLine(e)}`));
  }
  if (dates.length === 0) lines.push("", "잡힌 일정이 없어요.");
  return lines.join("\n");
}

/** The whole shoot day as one group-chat notice. */
export function dayNotice(project: string, day: { day_no: number; date: string | null }, d: DayData) {
  const scenes = (d.rows || []).filter((r) => r.type === "scene");
  const L = [`[${project}] ${day.day_no}회차 촬영 공지`, day.date ? koDate(day.date) : "날짜 미정"];
  L.push("");
  if (d.call_time) L.push(`콜타임 ${d.call_time}`);
  if (d.assembly) L.push(`집합 ${d.assembly}${d.assembly_address ? ` (${d.assembly_address})` : ""}`);
  if (d.parking) L.push(`주차 ${d.parking}`);
  if (d.shoot_start) L.push(`촬영 시작 ${d.shoot_start}`);
  if (d.wrap) L.push(`예상 종료 ${d.wrap}`);
  if (d.title) L.push(`장소 ${d.title.replace(/^\s*\d+\s*회차\s*[:：]\s*/, "")}`);
  if (scenes.length) { L.push("", "촬영 순서"); scenes.forEach((r) => L.push(`${r.start} S#${r.scene_no}${r.place ? ` ${r.place}` : ""}${r.cast?.length ? ` (${r.cast.join(", ")})` : ""}`)); }
  if (d.cast?.length) { L.push("", "배우 콜"); d.cast.forEach((c) => L.push([`${c.name}${c.character ? `(${c.character})` : ""}`, c.call, c.etc].filter(Boolean).join(" "))); }
  const props = d.prep_private ? d.props_list : d.props_list || d.prep;
  if (props?.trim()) { L.push("", "소품·준비", props.trim()); }
  if (d.weather || d.rain) L.push("", `날씨 ${[d.weather, d.rain && `강수 ${d.rain}`].filter(Boolean).join(", ")}`);
  if (d.notice) L.push("", "전달 사항", d.notice.trim());
  return L.join("\n").replace(/\n{3,}/g, "\n\n");
}
