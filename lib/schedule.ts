import type { CastCall, Cut, Person, Row, Scene } from "./types";

export const toMin = (t?: string) => {
  if (!t) return NaN;
  const m = /^(\d{1,2}):(\d{2})/.exec(t.trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : NaN;
};
export const toTime = (m: number) => {
  const v = ((Math.round(m) % 1440) + 1440) % 1440;
  return `${String(Math.floor(v / 60)).padStart(2, "0")}:${String(v % 60).padStart(2, "0")}`;
};
const round10 = (m: number) => Math.ceil(m / 10) * 10;
export const uid = () => Math.random().toString(36).slice(2, 10);

export type Rules = { perCut: number; move: number; setup: number };
export const DEFAULT_RULES: Rules = { perCut: 20, move: 30, setup: 30 };

type GenInput = {
  callTime: string; shootStart: string; scenes: Scene[]; cuts: Cut[]; placeOf: (s: Scene) => string;
  rules?: Rules; lunch?: string; dinner?: string;
};

/**
 * The draft timetable. Deterministic on purpose: the same scenes always give the same sheet.
 * Scenes keep the order they were picked in; a new place adds a move, meals land at the first gap after 12:00 / 18:00.
 */
export function draftTimetable(inp: GenInput): Row[] {
  const r = inp.rules ?? DEFAULT_RULES;
  const rows: Row[] = [];
  const call = toMin(inp.callTime) || 420;
  const start = Math.max(toMin(inp.shootStart) || call + 60, call);
  rows.push({ id: uid(), start: toTime(call), end: "", type: "note", text: "현장 집합" });
  if (start > call) rows.push({ id: uid(), start: toTime(call), end: toTime(start), type: "note", text: call < 540 ? "촬영 준비 및 조식" : "촬영 준비 및 세팅" });

  let t = start;
  let lunchDone = false, dinnerDone = false;
  const lunch = toMin(inp.lunch ?? "12:00"), dinner = toMin(inp.dinner ?? "18:00");
  let prevPlace = "";

  const meal = (label: string) => { rows.push({ id: uid(), start: toTime(t), end: toTime(t + 60), type: "note", text: label }); t += 60; };

  inp.scenes.forEach((s, i) => {
    const place = inp.placeOf(s) || "";
    if (i > 0 && place !== prevPlace) {
      const mins = r.move + r.setup;
      rows.push({ id: uid(), start: toTime(t), end: toTime(t + mins), type: "note", text: `이동(${prevPlace || "?"} > ${place || "?"}) 및 세팅` });
      t += mins;
    }
    if (!lunchDone && t >= lunch - 30) { meal("중식"); lunchDone = true; }
    if (!dinnerDone && t >= dinner - 30) { meal("석식"); dinnerDone = true; }
    const sceneCuts = inp.cuts.filter((c) => c.scene_id === s.id);
    const n = Math.max(sceneCuts.length, 1);
    const len = Math.max(30, round10(n * r.perCut));
    rows.push({
      id: uid(), start: toTime(t), end: toTime(t + len), type: "scene", text: s.summary || "",
      scene_id: s.id, scene_no: s.scene_no, dn: s.dn, place, cuts: sceneCuts.length || undefined,
      cast: s.cast_names, order: sceneCuts.map((c) => c.cut_no).join(">"), setup: "",
    });
    t += len;
    prevPlace = place;
  });
  rows.push({ id: uid(), start: toTime(t), end: "", type: "note", text: "촬영종료" });
  return rows;
}

/** Actors are called 60 min before their first scene for wardrobe and make-up, and wrap after their last. */
export function draftCastCalls(rows: Row[], people: Person[], prev: CastCall[] = []): CastCall[] {
  const names = new Map<string, { first: number; last: number }>();
  rows.filter((r) => r.type === "scene").forEach((r) => {
    (r.cast || []).forEach((n) => {
      const a = toMin(r.start), b = toMin(r.end || r.start);
      const cur = names.get(n);
      names.set(n, cur ? { first: Math.min(cur.first, a), last: Math.max(cur.last, b) } : { first: a, last: b });
    });
  });
  return [...names.entries()].map(([name, w]) => {
    const kept = prev.find((p) => p.name === name);
    const actor = people.find((p) => p.name === name || p.character === name);
    const call = toTime(w.first - 60);
    return {
      name: actor ? actor.name : name,
      character: actor?.character || (actor ? "" : name),
      call: kept?.call || call, costume: kept?.costume || call, makeup: kept?.makeup || call,
      done: kept?.done || toTime(w.last), etc: kept?.etc || "",
    };
  });
}

/** NOAA approximation; good to the minute for Korea. */
export function sunTimes(dateStr: string, lat = 37.5665, lon = 126.978, tz = 9) {
  const d = new Date(dateStr + "T12:00:00Z");
  if (isNaN(+d)) return { rise: "", set: "" };
  const start = Date.UTC(d.getUTCFullYear(), 0, 0);
  const N = Math.floor((+d - start) / 86400000);
  const rad = Math.PI / 180;
  const g = ((2 * Math.PI) / 365) * (N - 1);
  const eqt = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g));
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const ha = Math.acos(Math.cos(90.833 * rad) / (Math.cos(lat * rad) * Math.cos(decl)) - Math.tan(lat * rad) * Math.tan(decl)) / rad;
  const rise = 720 - 4 * (lon + ha) - eqt + tz * 60;
  const set = 720 - 4 * (lon - ha) - eqt + tz * 60;
  return { rise: toTime(rise), set: toTime(set) };
}

export const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
export function koDate(d?: string | null) {
  if (!d) return "날짜 미정";
  const x = new Date(d + "T00:00:00");
  return `${x.getFullYear()}년 ${x.getMonth() + 1}월 ${x.getDate()}일 (${WEEK[x.getDay()]})`;
}
export function shortDate(d?: string | null) {
  if (!d) return "미정";
  const x = new Date(d + "T00:00:00");
  return `${x.getMonth() + 1}/${x.getDate()} ${WEEK[x.getDay()]}`;
}
export const today = () => {
  const n = new Date();
  return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}-${String(n.getDate()).padStart(2, "0")}`;
};

/** Phone numbers and names out of pasted text, used when no AI key is set. */
export function looseContacts(text: string) {
  const out: { name: string; phone: string; role: string; dept: string }[] = [];
  text.split(/\n+/).forEach((line) => {
    const ph = /(01[016789])[-.\s]?(\d{3,4})[-.\s]?(\d{4})/.exec(line);
    if (!ph) return;
    const phone = `${ph[1]}-${ph[2]}-${ph[3]}`;
    const rest = line.replace(ph[0], " ").replace(/[|:,/·\-–]+/g, " ").trim().split(/\s+/).filter(Boolean);
    const name = rest.find((w) => /^[가-힣]{2,4}$/.test(w)) || rest[0] || "";
    const role = rest.filter((w) => w !== name).join(" ");
    out.push({ name, phone, role, dept: guessDept(role) });
  });
  return out;
}
export function guessDept(role = "") {
  if (/감독|조감독|연출|스크립터|SC/i.test(role) && !/촬영감독|미술감독|DOP/i.test(role)) return "연출부";
  if (/DOP|촬영|AC|포커스|그립/i.test(role)) return "촬영부";
  if (/조명|개퍼|gaffer/i.test(role)) return "조명부";
  if (/PD|제작|라인|로케/i.test(role)) return "제작부";
  if (/미술|소품|세트/i.test(role)) return "미술부";
  if (/분장|의상|헤어|메이크업/i.test(role)) return "분장·의상";
  if (/녹음|사운드|붐/i.test(role)) return "동시녹음";
  if (/배우|역/i.test(role)) return "배우";
  return "기타";
}
