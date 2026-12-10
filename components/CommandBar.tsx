"use client";
import { useEffect, useRef, useState } from "react";
import { announceChange, askAI, useProject } from "@/lib/data";
import { myName } from "@/lib/local";
import { DEPTS } from "@/lib/types";
import { DEFAULT_RULES, guessDept, today, WEEK } from "@/lib/schedule";
import { Icon } from "./Icon";
import { findParking } from "@/lib/parking";

type Done = { label: string; href: string };
type Turn = { id: number; text: string; reply?: string; done?: Done[]; error?: string; busy?: boolean };

const fmtPhone = (p = "") => { const d = p.replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : p; };
const v = (x: any) => (typeof x === "string" ? x.trim() : x) || null;

/** Pinned to the bottom of every 연출팀 screen: say it in a sentence, it lands in the right section. */
export function CommandBar() {
  const { db, project, base } = useProject();
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = turns.some((t) => t.busy);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); inputRef.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const run = async (actions: any[]): Promise<Done[]> => {
    const done: Done[] = [];
    const changed = new Set<string>();
    const pid = project.id;
    const { data: scenes } = await db.from("scenes").select("id, scene_no, sort");
    const sceneBy = (no: string) => (scenes || []).find((s) => s.scene_no === String(no).replace(/^S#?/i, "").trim());

    for (const a of actions) {
      try {
        switch (a.type) {
          case "add_event": {
            if (!a.title || !a.date) break;
            const { error } = await db.from("events").insert({ project_id: pid, title: a.title, date: a.date, start_time: v(a.start_time), kind: a.kind || "기타", place: v(a.place) });
            if (!error) { done.push({ label: `일정: ${a.date.slice(5).replace("-", "/")} ${a.title}`, href: "schedule" }); changed.add("events"); }
            break;
          }
          case "add_person": {
            if (!a.name) break;
            const dept = DEPTS.includes(a.dept) ? a.dept : guessDept(a.role);
            const { error } = await db.from("people").insert({ project_id: pid, name: a.name, dept, role: v(a.role), phone: fmtPhone(a.phone), character: v(a.character), sort: 999 });
            if (!error) { done.push({ label: `연락처: ${a.name} (${dept})`, href: "contacts" }); changed.add("people"); }
            break;
          }
          case "add_location": {
            if (!a.name) break;
            const { data: row, error } = await db.from("locations").insert({ project_id: pid, name: a.name, address: v(a.address), status: ["후보", "확정", "불가"].includes(a.status) ? a.status : "후보", contact_name: v(a.contact_name), contact_phone: fmtPhone(a.contact_phone) || null, parking: v(a.parking), facilities: v(a.facilities), note: v(a.note) }).select("id").single();
            if (!error) {
              done.push({ label: `로케이션: ${a.name}`, href: "locations" }); changed.add("locations");
              if (v(a.address) && row) findParking(a.address, a.name).then(async (r) => { if (r.data?.length) { await db.from("locations").update({ parking_spots: r.data }).eq("id", row.id); announceChange(["locations"]); } });
            }
            break;
          }
          case "update_location": {
            if (!a.name) break;
            const patch: any = {};
            ["address", "status", "contact_name", "contact_phone", "parking", "facilities", "note"].forEach((k) => { if (v(a[k])) patch[k] = a[k]; });
            const { data } = await db.from("locations").update(patch).ilike("name", `%${a.name}%`).select("name");
            if (data?.length) { done.push({ label: `로케이션 수정: ${data.map((d) => d.name).join(", ")}`, href: "locations" }); changed.add("locations"); }
            break;
          }
          case "add_scene": {
            if (!a.scene_no) break;
            const { data: row } = await db.from("scenes").insert({ project_id: pid, scene_no: String(a.scene_no), place: v(a.place), dn: /n|밤/i.test(a.dn || "") ? "N" : "D", ie: /e|외/i.test(a.ie || "") ? "E" : "I", summary: v(a.summary), cast_names: a.cast || [], props: v(a.props), sort: (scenes?.length || 0) + 1 }).select("id").single();
            if (row) {
              if (a.cuts?.length) await db.from("cuts").insert(a.cuts.map((c: any, i: number) => ({ project_id: pid, scene_id: row.id, cut_no: c.cut_no || String(i + 1), description: c.description || "", sort: i })));
              done.push({ label: `씬: S#${a.scene_no}${a.cuts?.length ? `, 컷 ${a.cuts.length}개` : ""}`, href: "cuts" }); changed.add("scenes"); changed.add("cuts");
            }
            break;
          }
          case "add_cut": {
            const s = sceneBy(a.scene_no); if (!s) break;
            let no = a.cut_no;
            if (!no) { const { data: c } = await db.from("cuts").select("cut_no").eq("scene_id", s.id); no = String((c || []).reduce((m, x) => Math.max(m, parseInt(x.cut_no) || 0), 0) + 1); }
            const { error } = await db.from("cuts").insert({ project_id: pid, scene_id: s.id, cut_no: no, description: a.description || "", sort: 99 });
            if (!error) { done.push({ label: `컷: S#${s.scene_no}-${no}`, href: "cuts" }); changed.add("cuts"); }
            break;
          }
          case "cut_status": {
            const s = sceneBy(a.scene_no); if (!s || !a.cut_no) break;
            const st = String(a.status || "").toUpperCase();
            const patch: any = { status: ["OK", "KEEP", "NG"].includes(st) ? st : "대기", updated_at: new Date().toISOString() };
            if (a.takes) patch.takes = Number(a.takes);
            const { data } = await db.from("cuts").update(patch).eq("scene_id", s.id).eq("cut_no", String(a.cut_no)).select("id");
            if (data?.length) { done.push({ label: `컷 체크: S#${s.scene_no}-${a.cut_no} ${patch.status}`, href: "cuts" }); changed.add("cuts"); }
            break;
          }
          case "availability": {
            const who = a.person_name || myName();
            if (!who || !a.date) break;
            const { error } = await db.from("availability").upsert({ project_id: pid, person_name: who, date: a.date, status: ["가능", "불가", "미정"].includes(a.status) ? a.status : "가능" }, { onConflict: "project_id,person_name,date" });
            if (!error) { done.push({ label: `가능일: ${who} ${a.date.slice(5).replace("-", "/")} ${a.status || "가능"}`, href: "schedule" }); changed.add("availability"); }
            break;
          }
          case "add_shoot_day": {
            const { data: ds } = await db.from("shoot_days").select("day_no");
            const n = (ds || []).reduce((m, d) => Math.max(m, d.day_no), 0) + 1;
            const ids = (a.scene_nos || []).map(sceneBy).filter(Boolean).map((s: any) => s.id);
            const { data: row } = await db.from("shoot_days").insert({ project_id: pid, day_no: n, date: v(a.date), status: "초안", data: { call_time: a.call_time || "07:00", shoot_start: "08:00", scene_ids: ids, rows: [], cast: [], rules: DEFAULT_RULES, meals: {} } }).select("id").single();
            if (row) { done.push({ label: `${n}회차 일촬표 (초안)`, href: `callsheet/${row.id}` }); changed.add("shoot_days"); }
            break;
          }
        }
      } catch { /* one failed action should not stop the rest */ }
    }
    if (changed.size) announceChange([...changed]);
    return done;
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if (!t || busy) return;
    const id = Date.now();
    setTurns((x) => [...x.slice(-4), { id, text: t, busy: true }]);
    setText(""); setOpen(true);
    const [{ data: scenes }, { data: locations }, { data: days }] = await Promise.all([
      db.from("scenes").select("scene_no, place, summary"), db.from("locations").select("name, status"), db.from("shoot_days").select("day_no, date"),
    ]);
    const now = new Date();
    const { data, error } = await askAI<{ reply: string; actions: any[] }>("command", { text: t, today: today(), weekday: WEEK[now.getDay()], me: myName(), scenes, locations, days });
    if (error || !data) { setTurns((x) => x.map((r) => (r.id === id ? { ...r, busy: false, error: error || "AI가 응답하지 않았어요." } : r))); return; }
    const done = await run(data.actions || []);
    setTurns((x) => x.map((r) => (r.id === id ? { ...r, busy: false, reply: data.reply, done, error: (data.actions || []).length && !done.length ? "넣을 곳을 찾지 못했어요. 조금 더 자세히 말해 주세요." : undefined } : r)));
  };

  return (
    <div className="cmd" data-open={open && turns.length ? "1" : "0"}>
      {open && turns.length > 0 && (
        <div className="cmd__log" aria-live="polite">
          <button className="iconbtn cmd__close" aria-label="대화 접기" onClick={() => setOpen(false)}><Icon name="down" size={18} /></button>
          {turns.map((t) => (
            <div key={t.id} className="cmd__turn">
              <p className="cmd__me">{t.text}</p>
              {t.busy && <p className="muted">넣는 중</p>}
              {t.reply && <p>{t.reply}</p>}
              {t.done && t.done.length > 0 && (
                <ul className="cmd__done">
                  {t.done.map((d, i) => <li key={i}><Icon name="check" size={16} /> <a href={`${base}/directing/${d.href}`}>{d.label}</a></li>)}
                </ul>
              )}
              {t.error && <p className="cmd__err">{t.error}</p>}
            </div>
          ))}
        </div>
      )}
      <form className="cmd__form" onSubmit={send}>
        <Icon name="wand" size={20} />
        <input ref={inputRef} className="cmd__input" value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setOpen(true)}
          placeholder="말로 입력하세요. 예: 20일 오후 2시 배우 리딩 추가" aria-label="AI에게 말로 입력하기" enterKeyHint="send" />
        <button className="btn btn--primary btn--sm" disabled={busy || !text.trim()}>{busy ? "넣는 중" : "넣기"}</button>
      </form>
    </div>
  );
}
