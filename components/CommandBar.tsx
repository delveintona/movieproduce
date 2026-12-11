"use client";
import { useEffect, useRef, useState } from "react";
import { announceChange, askAI, useProject } from "@/lib/data";
import { myName } from "@/lib/local";
import { DEPTS } from "@/lib/types";
import { DEFAULT_RULES, guessDept, today, WEEK } from "@/lib/schedule";
import { Icon } from "./Icon";
import { toast } from "./ui";
import { findParking } from "@/lib/parking";

type Done = { label: string; href: string };
type Item = { a: any; section: string; label: string; on: boolean };
type Question = { q: string; options?: string[]; a?: string };
type Turn = { id: number; text: string; files?: string[]; reply?: string; plan?: Item[]; questions?: Question[]; asked?: Question[]; round?: number; state: "busy" | "review" | "saving" | "done" | "cancel"; done?: Done[]; error?: string };
type Attach = { name: string; mime: string; size: number; data?: string; text?: string };

const fmtPhone = (p = "") => { const d = p.replace(/\D/g, ""); return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : p; };
const v = (x: any) => (typeof x === "string" ? x.trim() : x) || null;
const md = (d?: string) => (d ? d.slice(5).replace("-", "/") : "날짜 미정");
const join = (...xs: any[]) => xs.filter((x) => x && String(x).trim()).join(" ");

/** Where each action will land, in words a 막내 can check at a glance. */
const SECTIONS = ["일정", "연락처", "로케이션", "씬·컷", "컷 체크", "가능일", "일촬표"];
function describe(a: any): { section: string; label: string } | null {
  switch (a?.type) {
    case "add_event": return a.title ? { section: "일정", label: join(md(a.date), a.start_time, a.title, a.kind && `(${a.kind})`, a.place && `@ ${a.place}`) } : null;
    case "add_person": return a.name ? { section: "연락처", label: join(a.name, a.dept, a.role, a.character && `${a.character} 역`, a.phone) } : null;
    case "add_location": return a.name ? { section: "로케이션", label: join("새 장소", a.name, a.address && `(${a.address})`, a.status) } : null;
    case "update_location": return a.name ? { section: "로케이션", label: join(a.name, "고치기:", ["address", "status", "contact_name", "contact_phone", "parking", "facilities", "note"].filter((k) => v(a[k])).map((k) => a[k]).join(", ")) } : null;
    case "add_scene": return a.scene_no ? { section: "씬·컷", label: join(`S#${a.scene_no}`, a.dn && a.ie && `${/n|밤/i.test(a.dn) ? "N" : "D"}/${/e|외/i.test(a.ie) ? "E" : "I"}`, a.place, a.summary, a.cuts?.length && `컷 ${a.cuts.length}개`) } : null;
    case "add_cut": return a.scene_no ? { section: "씬·컷", label: join(`S#${a.scene_no}에 컷 추가`, a.cut_no, a.description) } : null;
    case "cut_status": return a.scene_no && a.cut_no ? { section: "컷 체크", label: join(`S#${a.scene_no}-${a.cut_no}`, String(a.status || "").toUpperCase(), a.takes ? `테이크 ${a.takes}` : "") } : null;
    case "availability": return a.date ? { section: "가능일", label: join(a.person_name || myName() || "나", md(a.date), a.status || "가능") } : null;
    case "add_shoot_day": return { section: "일촬표", label: join("새 회차", md(a.date), a.scene_nos?.length && `S#${a.scene_nos.join(", S#")}`, a.call_time && `콜 ${a.call_time}`) };
    default: return null;
  }
}

const OK_TYPES = /^(image\/(png|jpe?g|webp|heic|heif)|application\/pdf|text\/.*)$/;
const MAX = 3.5 * 1024 * 1024;
const readFile = (f: File) => new Promise<Attach>((res, rej) => {
  const r = new FileReader();
  const isText = f.type.startsWith("text/") || /\.(txt|csv|md|fountain)$/i.test(f.name);
  r.onerror = () => rej(r.error);
  r.onload = () => {
    const out = String(r.result || "");
    res(isText ? { name: f.name, mime: "text/plain", size: f.size, text: out } : { name: f.name, mime: f.type, size: f.size, data: out.split(",")[1] || "" });
  };
  if (isText) r.readAsText(f); else r.readAsDataURL(f);
});

/** Pinned to the bottom of every 연출팀 screen: say it in a sentence or drop a file, check what goes where, then OK. */
/** "12/11(목)=2026-12-11" for the next five weeks: the model picks dates from this instead of doing date math. */
function calendarTable(from: Date) {
  const out: string[] = [];
  for (let i = -1; i < 35; i++) {
    const d = new Date(from.getFullYear(), from.getMonth(), from.getDate() + i);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    out.push(`${d.getMonth() + 1}/${d.getDate()}(${WEEK[d.getDay()]})${i === 0 ? "오늘" : i === 1 ? "내일" : i === 2 ? "모레" : ""}=${iso}`);
  }
  return out.join(", ");
}

export function CommandBar() {
  const { db, project, base } = useProject();
  const [text, setText] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  /** Answers to questions ("1회차 콜타임 몇 시야?") show as a note above the input, not in the log. */
  const [memo, setMemo] = useState<{ q: string; text: string } | null>(null);
  const [open, setOpen] = useState(false);
  const [files, setFiles] = useState<Attach[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const busy = turns.some((t) => t.state === "busy" || t.state === "saving");

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); inputRef.current?.focus(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      const textLike = /\.(txt|csv|md|fountain)$/i.test(f.name);
      if (!OK_TYPES.test(f.type) && !textLike) { toast(`${f.name}: 사진, PDF, 텍스트 파일만 읽을 수 있어요. 한글·워드 파일은 PDF로 저장해서 올려 주세요.`); continue; }
      if (next.reduce((n, x) => n + x.size, 0) + f.size > MAX) { toast("파일은 한 번에 3.5MB까지 올릴 수 있어요."); break; }
      try { next.push(await readFile(f)); } catch { toast(`${f.name}을 읽지 못했어요.`); }
    }
    setFiles(next.slice(0, 5));
    setOpen(true);
    inputRef.current?.focus();
  };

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

  const patchTurn = (id: number, p: Partial<Turn>) => setTurns((x) => x.map((r) => (r.id === id ? { ...r, ...p } : r)));

  /** What was sent for each turn, so answering the AI's questions can resend it with the answers. */
  const sent = useRef(new Map<number, { t: string; att: typeof files }>());

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const t = text.trim();
    if ((!t && !files.length) || busy) return;
    const id = Date.now();
    const att = files;
    setTurns((x) => [...x.slice(-4), { id, text: t || "첨부한 파일을 알맞은 곳에 넣어 주세요", files: att.map((f) => f.name), state: "busy" }]);
    setText(""); setFiles([]); setOpen(true);
    sent.current.set(id, { t, att });
    await ask(id, t, att);
  };

  /** Every question asked in this turn so far, with its answer: sent back so the AI never asks the same thing twice. */
  const ask = async (id: number, t: string, att: typeof files, answered: Question[] = [], round = 0) => {
    const qa = answered.length ? "\n\n앞서 물어본 것에 대한 답:\n" + answered.map((q) => `- ${q.q} → ${q.a?.trim() || "모름, 비워 두기"}`).join("\n") : "";
    const [{ data: scenes }, { data: locations }, { data: days }, { data: people }, { data: events }] = await Promise.all([
      db.from("scenes").select("scene_no, place, summary, cast_names, props"),
      db.from("locations").select("name, address, status, parking_spots"),
      db.from("shoot_days").select("day_no, date, status, data"),
      db.from("people").select("name, dept, role, character, phone"),
      db.from("events").select("title, date, start_time, kind, place, note").gte("date", today()).order("date").limit(40),
    ]);
    const dayInfo = (days || []).map((d: any) => ({ day_no: d.day_no, date: d.date, status: d.status, title: d.data?.title, call_time: d.data?.call_time, assembly: d.data?.assembly, cast: (d.data?.cast || []).map((c: any) => ({ name: c.name, call: c.call, etc: c.etc })), prep: d.data?.prep, notice: d.data?.notice }));
    const locs = (locations || []).map((l: any) => { const sp = (l.parking_spots || []).find((x: any) => x.chosen) || (l.parking_spots || [])[0]; return { name: l.name, address: l.address, status: l.status, parking: sp ? `${sp.name}${sp.address ? ` (${sp.address})` : ""}` : "" }; });
    const now = new Date();
    const typed = att.filter((f) => f.text).map((f) => `\n\n[첨부: ${f.name}]\n${f.text!.slice(0, 40000)}`).join("");
    const { data, error } = await askAI<{ reply: string; answer?: string; actions: any[]; questions?: Question[] }>("command", {
      text: (t || "첨부한 파일 내용을 알맞은 곳에 빠짐없이 넣어 줘") + typed + qa, today: today(), weekday: WEEK[now.getDay()], me: myName(), calendar: calendarTable(now),
      scenes, locations: locs, days: (days || []).map((d: any) => ({ day_no: d.day_no, date: d.date })), dayInfo, people, events,
      asked: answered.map((q) => `- ${q.q} → ${q.a?.trim() || "모름"}`).join("\n"), askedList: answered.map((q) => q.q), round,
      files: att.filter((f) => f.data).map((f) => ({ mime: f.mime, data: f.data, name: f.name })),
    });
    if (error || !data) return patchTurn(id, { state: "done", error: error || "AI가 응답하지 않았어요." });
    const plan = (data.actions || []).map((a) => { const d = describe(a); return d ? { a, ...d, on: true } : null; }).filter(Boolean) as Item[];
    const seen = new Set(answered.map((q) => q.q.replace(/\s/g, "")));
    const questions = (data.questions || []).filter((q) => q?.q?.trim() && !seen.has(q.q.replace(/\s/g, ""))).slice(0, 3).map((q) => ({ q: q.q.trim(), options: (q.options || []).filter(Boolean).slice(0, 4) }));
    const answer = (data.answer || "").trim();
    if (answer) setMemo({ q: t, text: answer });
    if (!plan.length && !questions.length) {
      if (answer) return setTurns((x) => x.filter((r) => r.id !== id));
      return patchTurn(id, { state: "done", reply: data.reply, error: "넣을 내용을 찾지 못했어요. 조금 더 자세히 말해 주세요." });
    }
    patchTurn(id, { state: "review", reply: data.reply, plan, questions, asked: answered, round });
  };

  const answer = (id: number, i: number, a: string) => setTurns((x) => x.map((r) => (r.id === id && r.questions ? { ...r, questions: r.questions.map((q, j) => (j === i ? { ...q, a } : q)) } : r)));
  const reask = async (t: Turn) => {
    const s = sent.current.get(t.id);
    if (!s || !t.questions) return;
    if (!t.questions.some((q) => q.a?.trim())) return toast("하나 이상 답해 주세요.");
    patchTurn(t.id, { state: "busy", plan: undefined, questions: undefined, reply: undefined });
    await ask(t.id, s.t, s.att, [...(t.asked || []), ...t.questions], (t.round || 0) + 1);
  };

  const toggle = (id: number, i: number) => setTurns((x) => x.map((r) => (r.id === id && r.plan ? { ...r, plan: r.plan.map((p, j) => (j === i ? { ...p, on: !p.on } : p)) } : r)));
  const confirm = async (t: Turn) => {
    const picked = (t.plan || []).filter((p) => p.on).map((p) => p.a);
    if (!picked.length) return toast("넣을 항목을 하나 이상 골라 주세요.");
    patchTurn(t.id, { state: "saving" });
    const done = await run(picked);
    patchTurn(t.id, { state: "done", done, error: done.length < picked.length ? `${picked.length - done.length}개는 넣지 못했어요. 씬 번호나 이름을 확인해 주세요.` : undefined });
  };

  return (
    <div className="cmd" data-open={open && turns.length ? "1" : "0"}>
      {open && turns.length > 0 && (
        <div className="cmd__log" aria-live="polite">
          <button className="iconbtn cmd__close" aria-label="대화 접기" onClick={() => setOpen(false)}><Icon name="down" size={18} /></button>
          {turns.map((t) => (
            <div key={t.id} className="cmd__turn">
              <p className="cmd__me">{t.text}{t.files?.length ? <span className="cmd__mefiles"><Icon name="clip" size={14} /> {t.files.join(", ")}</span> : null}</p>
              {t.state === "busy" && <p className="muted">{t.files?.length ? "파일을 읽고 정리하는 중이에요. 긴 대본은 1~2분 걸려요." : "정리하는 중"}</p>}
              {t.reply && <p>{t.reply}</p>}
              {t.questions && t.questions.length > 0 && t.state === "review" && (
                <div className="plan plan--ask">
                  <p className="plan__lead">확실하지 않은 게 있어요. 알려 주시면 다시 정리할게요.</p>
                  {t.questions.map((q, i) => (
                    <fieldset key={i} className="plan__group ask">
                      <legend>{q.q}</legend>
                      {q.options && q.options.length > 0 && (
                        <div className="ask__opts">
                          {q.options.map((o) => <button type="button" key={o} className="ask__opt" aria-pressed={q.a === o} onClick={() => answer(t.id, i, q.a === o ? "" : o)}>{o}</button>)}
                        </div>
                      )}
                      <input className="input input--sm" aria-label={`${q.q} 직접 적기`} placeholder="직접 적기" value={q.options?.includes(q.a || "") ? "" : q.a || ""} onChange={(e) => answer(t.id, i, e.target.value)} />
                    </fieldset>
                  ))}
                  <div className="plan__actions">
                    <button className="btn btn--primary btn--sm" onClick={() => reask(t)}><Icon name="check" size={16} /> 답하고 다시 정리</button>
                    {!t.plan?.length && <button className="btn btn--sm btn--quiet" onClick={() => patchTurn(t.id, { state: "cancel" })}>취소</button>}
                  </div>
                </div>
              )}
              {t.plan && t.plan.length > 0 && (t.state === "review" || t.state === "saving") && (
                <div className="plan">
                  <p className="plan__lead">{t.questions?.length ? "확실한 것만 먼저 넣을 수도 있어요. 빼고 싶은 건 체크를 풀어 주세요." : "이렇게 넣을게요. 빼고 싶은 건 체크를 풀어 주세요."}</p>
                  {SECTIONS.filter((s) => t.plan!.some((p) => p.section === s)).map((s) => (
                    <fieldset key={s} className="plan__group">
                      <legend>{s} <span className="mono muted">{t.plan!.filter((p) => p.section === s && p.on).length}</span></legend>
                      {t.plan!.map((p, i) => p.section !== s ? null : (
                        <label key={i} className="plan__item">
                          <input type="checkbox" checked={p.on} onChange={() => toggle(t.id, i)} disabled={t.state === "saving"} />
                          <span>{p.label}</span>
                        </label>
                      ))}
                    </fieldset>
                  ))}
                  <div className="plan__actions">
                    <button className="btn btn--primary btn--sm" onClick={() => confirm(t)} disabled={t.state === "saving"}><Icon name="check" size={16} /> {t.state === "saving" ? "넣는 중" : `확인, ${t.plan.filter((p) => p.on).length}개 넣기`}</button>
                    <button className="btn btn--sm btn--quiet" onClick={() => patchTurn(t.id, { state: "cancel" })} disabled={t.state === "saving"}>취소</button>
                  </div>
                </div>
              )}
              {t.state === "cancel" && <p className="muted">넣지 않았어요.</p>}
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
      {files.length > 0 && (
        <ul className="cmd__files">
          {files.map((f, i) => (
            <li key={i}><Icon name="clip" size={14} /> <span>{f.name}</span>
              <button className="iconbtn iconbtn--sm" aria-label={`${f.name} 빼기`} onClick={() => setFiles(files.filter((_, j) => j !== i))}><Icon name="x" size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      {memo && (
        <aside className="cmd__memo" aria-live="polite" aria-label="AI 답">
          <p className="cmd__memoq">{memo.q}</p>
          <p className="cmd__memoa">{memo.text}</p>
          <button className="iconbtn iconbtn--sm cmd__memox" aria-label="답 닫기" onClick={() => setMemo(null)}><Icon name="x" size={16} /></button>
        </aside>
      )}
      <form className="cmd__form" data-tour="ai" onSubmit={send}
        onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); addFiles(e.dataTransfer.files); }}>
        <button type="button" className="iconbtn cmd__attach" aria-label="파일 올리기 (대본, 연락처 표, 사진, PDF)" onClick={() => fileRef.current?.click()} disabled={busy}><Icon name="clip" size={20} /></button>
        <input ref={fileRef} type="file" hidden multiple accept="image/*,application/pdf,.txt,.csv,.md,.fountain" onChange={(e) => { addFiles(e.target.files); e.target.value = ""; }} />
        <input ref={inputRef} className="cmd__input" value={text} onChange={(e) => setText(e.target.value)} onFocus={() => setOpen(true)}
          placeholder={files.length ? "이 파일로 뭘 할지 적어도 되고, 그냥 보내기를 눌러도 돼요" : "말로 입력하거나 파일을 올리세요. 예: 20일 오후 2시 배우 리딩"} aria-label="AI에게 말로 입력하기" enterKeyHint="send" />
        <button className="btn btn--primary btn--sm" disabled={busy || (!text.trim() && !files.length)}>{busy ? "정리 중" : "보내기"}</button>
      </form>
    </div>
  );
}
