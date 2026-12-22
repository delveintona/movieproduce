"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useProject, useRows } from "@/lib/data";
import { Confirm, Empty, ErrorBox, SaveInput, Skeleton, toast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { savePdf } from "@/lib/pdf";

type Take = { id: string; project_id: string; scene_no: string; cut_no: string; take_no: number; result: string; memo: string; created_at: string };
type Slate = { s: string; c: string; t: number; memo: string; result: string };

const RESULTS = ["OK", "KEEP", "NG"] as const;
const num = (v: string) => parseInt(v, 10) || 0;
/** "3" → "4", "12A" → "13": the number moves, a letter suffix is dropped. */
const step = (v: string, d: number) => String(Math.max(1, num(v) + d));
const dayOf = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });
/** "12/21 08:28", Seoul time. */
const hhmm = (iso: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`;
};
const byOrder = (a: Take, b: Take) => num(a.scene_no) - num(b.scene_no) || a.scene_no.localeCompare(b.scene_no) || num(a.cut_no) - num(b.cut_no) || a.cut_no.localeCompare(b.cut_no) || a.take_no - b.take_no || a.created_at.localeCompare(b.created_at);

export default function TakeLog() {
  const { project, key, base } = useProject();
  const takes = useRows<Take>("takes", [{ col: "created_at" }]);
  const store = `mp.slate.${key}`;
  const [slate, setSlateRaw] = useState<Slate>({ s: "1", c: "1", t: 1, memo: "", result: "" });
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  // Everything by default: a new day must never make yesterday's takes look gone.
  const [day, setDay] = useState<string>("all");
  const printRef = useRef<HTMLDivElement>(null);
  const [pdfBusy, setPdfBusy] = useState(false);

  const setSlate = (p: Partial<Slate>) => setSlateRaw((cur) => { const n = { ...cur, ...p }; try { localStorage.setItem(store, JSON.stringify(n)); } catch {} return n; });

  // Pick up where this phone left off; otherwise the take after the last one anyone recorded.
  useEffect(() => {
    if (ready || takes.status !== "ok") return;
    let saved: Slate | null = null;
    try { saved = JSON.parse(localStorage.getItem(store) || "null"); } catch {}
    const last = takes.rows[takes.rows.length - 1];
    if (saved?.s) setSlateRaw(saved);
    else if (last) setSlateRaw({ s: last.scene_no, c: last.cut_no, t: last.take_no + 1, memo: last.memo || "", result: "" });
    setReady(true);
  }, [takes.status, takes.rows, ready, store]);

  const days = useMemo(() => Array.from(new Set(takes.rows.map((t) => dayOf(t.created_at)))).sort().reverse(), [takes.rows]);
  const shown = useMemo(() => takes.rows.filter((t) => !day || day === "all" || dayOf(t.created_at) === day).sort(byOrder), [takes.rows, day]);
  const latest = shown; // already in scene, cut, take order
  const [fresh, setFresh] = useState("");
  const [editing, setEditing] = useState<Take | null>(null);
  // When the big slate scrolls away, a slim copy stays pinned under the header.
  const slateRef = useRef<HTMLDivElement>(null);
  const [pinned, setPinned] = useState(false);
  const [pinTop, setPinTop] = useState(56);
  useEffect(() => {
    const el = slateRef.current; if (!el) return;
    const io = new IntersectionObserver(([e]) => {
      const off = (sel: string) => { const n = document.querySelector(sel); if (!n) return 0; const r = n.getBoundingClientRect(); return r.top < 120 ? r.bottom : 0; };
      setPinTop(Math.max(off(".topbar"), off(".tabs")));
      setPinned(!e.isIntersecting && e.boundingClientRect.top < 0);
    }, { threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const scenes = useMemo(() => Array.from(new Set(shown.map((t) => t.scene_no))), [shown]);

  const nextScene = () => setSlate({ s: step(slate.s, 1), c: "1", t: 1, memo: "", result: "" });
  const prevScene = () => setSlate({ s: step(slate.s, -1), c: "1", t: 1, result: "" });
  const nextCut = () => setSlate({ c: step(slate.c, 1), t: 1, result: "" });
  const prevCut = () => setSlate({ c: step(slate.c, -1), t: 1, result: "" });

  const confirm = async () => {
    if (busy) return;
    if (!slate.s.trim() || !slate.c.trim() || slate.t < 1) return toast("씬, 컷, 테이크 번호를 확인해 주세요.");
    setBusy(true);
    try {
      const result = slate.result || "OK";
      const [row] = await takes.insert({ scene_no: slate.s.trim(), cut_no: slate.c.trim(), take_no: slate.t, result, memo: slate.memo.trim() } as any);
      if (row) setFresh(row.id);
      // OK closes the cut: on to the next cut, take 1. KEEP and NG go again: next take, same cut.
      if (result === "OK") { toast(`S#${slate.s} C#${slate.c} T${slate.t} OK. 다음 컷으로 넘어가요.`); setSlate({ c: step(slate.c, 1), t: 1, result: "", memo: "" }); }
      else { toast(`S#${slate.s} C#${slate.c} T${slate.t} ${result} 기록했어요.`); setSlate({ t: slate.t + 1, result: "", memo: "" }); }
    } catch { toast("기록하지 못했어요. 인터넷 연결을 확인해 주세요."); }
    setBusy(false);
  };

  const cycle = (t: Take) => {
    const order = ["", ...RESULTS];
    const next = order[(order.indexOf(t.result) + 1) % order.length];
    takes.update(t.id, { result: next } as any).catch(() => toast("저장하지 못했어요."));
  };

  const pdf = async () => {
    if (!printRef.current || pdfBusy) return;
    setPdfBusy(true);
    try { await savePdf(printRef.current, "portrait", `${project.name} 씬컷테이크표${day && day !== "all" ? ` ${day}` : ""}`, { rows: "tbody tr", head: "thead", keepWithNext: ".band" }); toast("PDF를 저장했어요."); }
    catch { toast("PDF를 만들지 못했어요."); }
    setPdfBusy(false);
  };

  const title = day && day !== "all" ? day : "전체";

  return (
    <main className="page">
      <div className="page__head page__head--row">
        <div>
          <h1>빠른 테이크 기록</h1>
          <p className="muted">번호를 넘기고 확정을 누르면 아래 씬·컷·테이크표에 바로 쌓여요.</p>
        </div>
        <div className="btnrow"><a className="btn" href={`${base}/directing/cuts`}><Icon name="back" size={18} /> 컷 체크</a></div>
      </div>

      <section className="slate" aria-label="슬레이트">
        <div className="slate__nums" ref={slateRef}>
          <Counter label="씬" value={slate.s} onChange={(v) => setSlate({ s: v })} onMinus={prevScene} onPlus={nextScene} />
          <Counter label="컷" value={slate.c} onChange={(v) => setSlate({ c: v })} onMinus={prevCut} onPlus={nextCut} />
          <Counter label="테이크" value={String(slate.t)} onChange={(v) => setSlate({ t: Math.max(1, num(v)) })} onMinus={() => setSlate({ t: Math.max(1, slate.t - 1) })} onPlus={() => setSlate({ t: slate.t + 1 })} numeric />
        </div>
        <div className="slate__res" role="group" aria-label="결과 (안 고르면 OK)">
          {RESULTS.map((r) => <button key={r} className={`stbtn stbtn--${r.toLowerCase()}`} aria-pressed={slate.result === r} onClick={() => setSlate({ result: slate.result === r ? "" : r })}>{r}</button>)}
        </div>
        <label className="field">
          <span className="field__label">메모: 무슨 씬인지, 이 테이크 특이사항</span>
          <textarea className="input textarea slate__memo" rows={2} value={slate.memo} onChange={(e) => setSlate({ memo: e.target.value })} placeholder="예: 서점, 유예서 책 고르는 장면 / 마지막에 소리 들어옴" />
        </label>
        <button className="btn btn--primary slate__go" onClick={confirm} disabled={busy || !ready}>
          <Icon name="check" size={22} /> 확정 <span className="mono">S#{slate.s} C#{slate.c} T{slate.t}</span>
        </button>
        <p className="muted small">결과를 안 고르면 OK로 들어가요. OK면 다음 컷 1테이크로, KEEP·NG면 같은 컷 다음 테이크로 넘어가요. 메모 칸은 비워지고, 기록은 아래 표에 씬·컷·테이크 순서로 들어가요. 방금 넣은 줄은 초록색이에요. 표의 숫자와 메모는 눌러서 고칠 수 있어요.</p>
      </section>

      {pinned && (
        <div className="minislate" style={{ top: pinTop }} role="group" aria-label="번호 넘기기">
          <Mini label="S" value={slate.s} onMinus={prevScene} onPlus={nextScene} />
          <Mini label="C" value={slate.c} onMinus={prevCut} onPlus={nextCut} />
          <Mini label="T" value={String(slate.t)} onMinus={() => setSlate({ t: Math.max(1, slate.t - 1) })} onPlus={() => setSlate({ t: slate.t + 1 })} />
          <button className="btn btn--primary minislate__go" onClick={confirm} disabled={busy || !ready} aria-label={`확정 S#${slate.s} C#${slate.c} T${slate.t}`}><Icon name="check" size={18} /> 확정</button>
        </div>
      )}

      <div className="filterbar">
        <h2 className="takes__title">씬·컷·테이크표</h2>
        {days.length > 0 && (
          <label className="field field--inline">
            <span className="field__label">날짜</span>
            <select className="input" value={day} onChange={(e) => setDay(e.target.value)}>
              <option value="all">전체</option>
              {days.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>
          </label>
        )}
        {shown.length > 0 && <button className="btn btn--sm" onClick={pdf} disabled={pdfBusy}><Icon name="print" size={16} /> {pdfBusy ? "PDF 만드는 중" : "PDF 저장"}</button>}
        {shown.length > 0 && <p className="tally"><span className="mono strong">{shown.length}</span>테이크 · OK <span className="mono strong">{shown.filter((t) => t.result === "OK").length}</span></p>}
      </div>

      {takes.status === "loading" && <Skeleton rows={4} />}
      {takes.status === "error" && <ErrorBox retry={takes.reload} />}
      {takes.status === "ok" && shown.length === 0 && <Empty title="아직 기록이 없어요" body="위에서 번호를 맞추고 확정을 누르면 여기에 표로 쌓여요." />}

      {shown.length > 0 && (
        <ol className="takelist" aria-label="기록한 테이크, 씬·컷·테이크 순">
          <li className="takelist__head" aria-hidden="true"><span>S#</span><span>C#</span><span>T#</span><span>결과</span><span>메모</span><span /></li>
          {latest.map((t) => (
            <li key={t.id} className={`takelist__row${t.id === fresh ? " is-fresh" : ""}`}>
              <SaveInput className="input takelist__num mono" inputMode="numeric" aria-label="씬 번호" value={t.scene_no} onFocus={(e) => e.currentTarget.select()} onSave={(v) => v.trim() && takes.update(t.id, { scene_no: v.trim() } as any).catch(() => toast("저장하지 못했어요."))} />
              <SaveInput className="input takelist__num mono" inputMode="numeric" aria-label="컷 번호" value={t.cut_no} onFocus={(e) => e.currentTarget.select()} onSave={(v) => v.trim() && takes.update(t.id, { cut_no: v.trim() } as any).catch(() => toast("저장하지 못했어요."))} />
              <SaveInput className="input takelist__num mono" inputMode="numeric" aria-label="테이크 번호" value={String(t.take_no)} onFocus={(e) => e.currentTarget.select()} onSave={(v) => num(v) > 0 && takes.update(t.id, { take_no: num(v) } as any).catch(() => toast("저장하지 못했어요."))} />
              <button className={`takes__res stbtn stbtn--${(t.result || "none").toLowerCase()}`} aria-pressed={!!t.result} onClick={() => cycle(t)} aria-label="결과 바꾸기">{t.result || "–"}</button>
              <button type="button" className={`takelist__memo${t.memo ? "" : " is-empty"}`} onClick={() => setEditing(t)} aria-label={`메모 크게 보고 고치기: ${t.memo || "비어 있음"}`}>{t.memo || <span className="muted">메모 없음</span>}<span className="takelist__time mono">{hhmm(t.created_at)}</span></button>
              <Confirm label={`S#${t.scene_no} C#${t.cut_no} T${t.take_no} 지우기`} onYes={() => takes.remove(t.id).catch(() => toast("지우지 못했어요."))} />
            </li>
          ))}
        </ol>
      )}

      {editing && <MemoSheet take={editing} onClose={() => setEditing(null)} onSave={(v) => { const id = editing.id; setEditing(null); if (v !== editing.memo) takes.update(id, { memo: v } as any).catch(() => toast("저장하지 못했어요.")); }} />}

      <div className="print-area" aria-hidden="true" ref={printRef}>
        <article className="paper">
          <table className="ps">
            <colgroup><col style={{ width: "8%" }} /><col style={{ width: "8%" }} /><col style={{ width: "8%" }} /><col style={{ width: "10%" }} /><col /><col style={{ width: "15%" }} /></colgroup>
            <thead>
              <tr className="band"><th colSpan={6}>{project.name} 씬·컷·테이크표 ({title})</th></tr>
              <tr><th>S#</th><th>C#</th><th>T#</th><th>결과</th><th>메모</th><th>시각</th></tr>
            </thead>
            {scenes.map((s) => (
              <tbody key={s}>
                <tr className="band"><td colSpan={6} style={{ textAlign: "left" }}>S#{s}</td></tr>
                {shown.filter((t) => t.scene_no === s).map((t) => (
                  <tr key={t.id}><td className="center mono">{t.scene_no}</td><td className="center mono">{t.cut_no}</td><td className="center mono">{t.take_no}</td><td className="center strong">{t.result}</td><td>{t.memo}</td><td className="center mono">{hhmm(t.created_at)}</td></tr>
                ))}
              </tbody>
            ))}
          </table>
        </article>
      </div>
    </main>
  );
}

function MemoSheet({ take, onClose, onSave }: { take: Take; onClose: () => void; onSave: (v: string) => void }) {
  const [v, setV] = useState(take.memo);
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const el = ref.current; if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); }
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [onClose]);
  return (
    <div className="sheet" role="dialog" aria-modal="true" aria-label="메모 고치기" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="sheet__box">
        <div className="sheet__head">
          <h3 className="mono">S#{take.scene_no} C#{take.cut_no} T{take.take_no}{take.result ? ` · ${take.result}` : ""}</h3>
          <button className="iconbtn" onClick={onClose} aria-label="닫기"><Icon name="close" /></button>
        </div>
        <textarea ref={ref} className="input textarea sheet__text" rows={6} value={v} onChange={(e) => setV(e.target.value)} placeholder="무슨 씬인지, 이 테이크 특이사항" />
        <div className="btnrow sheet__btns">
          <button className="btn" onClick={onClose}>취소</button>
          <button className="btn btn--primary" onClick={() => onSave(v.trim())}><Icon name="check" size={18} /> 저장</button>
        </div>
      </div>
    </div>
  );
}

function Mini({ label, value, onMinus, onPlus }: { label: string; value: string; onMinus: () => void; onPlus: () => void }) {
  const name = label === "S" ? "씬" : label === "C" ? "컷" : "테이크";
  return (
    <div className="mini">
      <button className="mini__btn" aria-label={`${name} 하나 빼기`} onClick={onMinus}><Icon name="minus" size={18} /></button>
      <span className="mini__val mono"><span className="mini__label">{label}</span>{value}</span>
      <button className="mini__btn mini__btn--plus" aria-label={`다음 ${name}`} onClick={onPlus}><Icon name="plus" size={18} /></button>
    </div>
  );
}

function Counter({ label, value, onChange, onMinus, onPlus, numeric }: { label: string; value: string; onChange: (v: string) => void; onMinus: () => void; onPlus: () => void; numeric?: boolean }) {
  return (
    <div className="counter">
      <span className="counter__label">{label}</span>
      <input className="counter__val mono" aria-label={`${label} 번호`} inputMode={numeric ? "numeric" : "text"} value={value} onChange={(e) => onChange(e.target.value)} onFocus={(e) => e.target.select()} />
      <div className="counter__row">
        <button className="counter__btn" aria-label={`${label} 하나 빼기`} onClick={onMinus}><Icon name="minus" size={26} /></button>
        <button className="counter__btn counter__btn--plus" aria-label={`다음 ${label}`} onClick={onPlus}><Icon name="plus" size={26} /></button>
      </div>
    </div>
  );
}
