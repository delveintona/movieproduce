"use client";
import { useEffect, useMemo, useState } from "react";
import { useProject, useRows } from "@/lib/data";
import type { Avail, EventItem, ShootDay } from "@/lib/types";
import { koDate, today, WEEK } from "@/lib/schedule";
import { myName, setMyName } from "@/lib/local";
import { Confirm, copyText, ErrorBox, Field, Skeleton, toast } from "@/components/ui";
import { dayToCal, eventLine, eventsText, eventToCal, googleCalUrl, saveIcs } from "@/lib/kakao";
import { Icon } from "@/components/Icon";

const KINDS = ["회의", "리딩", "리허설", "헌팅", "테스트 촬영", "촬영", "기타"];
const CYCLE: Record<string, string | null> = { "": "가능", 가능: "불가", 불가: "미정", 미정: null };
const ymd = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

export default function Schedule() {
  const { base, project } = useProject();
  const events = useRows<EventItem>("events", [{ col: "date" }, { col: "start_time" }]);
  const avail = useRows<Avail>("availability", [{ col: "date" }]);
  const days = useRows<ShootDay>("shoot_days", [{ col: "date" }]);
  const now = new Date();
  const [ym, setYm] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [mode, setMode] = useState<"view" | "mine">("view");
  const [me, setMe] = useState("");
  const [sel, setSel] = useState(today());
  const [form, setForm] = useState({ title: "", kind: "회의", start_time: "", place: "" });

  useEffect(() => { setMe(myName()); }, []);

  const cells = useMemo(() => {
    const first = new Date(ym.y, ym.m, 1).getDay();
    const n = new Date(ym.y, ym.m + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => ymd(ym.y, ym.m, i + 1))];
  }, [ym]);

  const people = useMemo(() => [...new Set(avail.rows.map((a) => a.person_name))], [avail.rows]);
  const on = (date: string) => ({
    ev: events.rows.filter((e) => e.date === date),
    sd: days.rows.filter((d) => d.date === date),
    ok: avail.rows.filter((a) => a.date === date && a.status === "가능"),
    no: avail.rows.filter((a) => a.date === date && a.status === "불가"),
    mine: avail.rows.find((a) => a.date === date && a.person_name === me.trim()),
  });

  const best = useMemo(() => {
    const monthDates = cells.filter(Boolean) as string[];
    return monthDates
      .map((d) => ({ d, ok: avail.rows.filter((a) => a.date === d && a.status === "가능").length, no: avail.rows.filter((a) => a.date === d && a.status === "불가").length }))
      .filter((x) => x.ok > 0 && x.d >= today())
      .sort((a, b) => b.ok - a.ok || a.no - b.no || a.d.localeCompare(b.d))
      .slice(0, 5);
  }, [cells, avail.rows]);

  const tapMine = async (date: string) => {
    const name = me.trim();
    if (!name) return toast("먼저 내 이름을 적어 주세요.");
    setMyName(name);
    const cur = avail.rows.find((a) => a.date === date && a.person_name === name);
    const next = CYCLE[cur?.status || ""];
    try {
      if (!cur && next) await avail.insert({ person_name: name, date, status: next } as any);
      else if (cur && next) await avail.update(cur.id, { status: next } as any);
      else if (cur) await avail.remove(cur.id);
    } catch { toast("저장하지 못했어요."); avail.reload(); }
  };

  const addEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return toast("일정 이름을 적어 주세요.");
    try { await events.insert({ ...form, title: form.title.trim(), date: sel } as any); setForm({ ...form, title: "", start_time: "", place: "" }); }
    catch { toast("저장하지 못했어요."); }
  };

  const shift = (k: number) => setYm(({ y, m }) => { const d = new Date(y, m + k, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const loading = events.status === "loading" || avail.status === "loading";
  const day = on(sel);
  const upcoming = events.rows.filter((e) => e.date >= today());
  const upShoots = days.rows.filter((d) => d.date && d.date >= today());
  /** Everything from today on, shoot days included, into the phone's own calendar. */
  const toCalendar = () => {
    const items = [...upShoots.map((d) => dayToCal(project.name, d, d.data)), ...upcoming.map((e) => eventToCal(project.name, e))];
    if (!items.length) return toast("앞으로 잡힌 일정이 없어요.");
    saveIcs(`${project.name} 일정`, project.name, items);
    toast(`${items.length}개 일정을 캘린더 파일로 받았어요. 파일을 열면 휴대폰 캘린더에 들어가요.`);
  };
  const copyUpcoming = () => copyText(eventsText(project.name, "앞으로 일정", upcoming, upShoots), "앞으로 일정을 복사했어요. 카톡방에 붙여 넣으세요.");
  const copyDay = () => copyText(eventsText(project.name, koDate(sel), day.ev, day.sd), `${koDate(sel)} 일정을 복사했어요`);

  return (
    <main className="page page--wide">
      <div className="page__head page__head--row" data-tour="head">
        <div>
          <h1>일정</h1>
          <p className="muted">회의, 리허설, 촬영일을 공유하고, 각자 되는 날을 눌러 모아요.</p>
        </div>
        <div className="btnrow" data-tour="cal">
          <button className="btn" onClick={copyUpcoming}><Icon name="copy" size={18} /> 일정 복사</button>
          <button className="btn" onClick={toCalendar}><Icon name="calendar" size={18} /> 내 캘린더에 넣기</button>
        </div>
        <div className="seg" role="tablist" aria-label="보기 방식">
          <button role="tab" aria-selected={mode === "view"} onClick={() => setMode("view")}>전체 일정</button>
          <button role="tab" aria-selected={mode === "mine"} onClick={() => setMode("mine")}>내 가능일 입력</button>
        </div>
      </div>

      {mode === "mine" && (
        <div className="panel panel--tight">
          <Field label="내 이름">
            <input className="input" value={me} onChange={(e) => setMe(e.target.value)} onBlur={() => me.trim() && setMyName(me)} placeholder="이름을 적고 날짜를 눌러요" />
          </Field>
          <p className="muted">날짜를 누를 때마다 <span className="avail avail--ok">가능</span> <span className="avail avail--no">불가</span> <span className="avail avail--maybe">미정</span> 순서로 바뀌고, 한 번 더 누르면 지워져요.</p>
        </div>
      )}

      <div className="cal-wrap">
        <section className="cal" aria-label={`${ym.y}년 ${ym.m + 1}월`}>
          <header className="cal__head">
            <button className="iconbtn" aria-label="이전 달" onClick={() => shift(-1)}><Icon name="back" /></button>
            <h2 className="mono">{ym.y}. {String(ym.m + 1).padStart(2, "0")}</h2>
            <button className="iconbtn cal__next" aria-label="다음 달" onClick={() => shift(1)}><Icon name="back" /></button>
            <button className="btn btn--sm btn--quiet" onClick={() => { setYm({ y: now.getFullYear(), m: now.getMonth() }); setSel(today()); }}>오늘</button>
          </header>
          {loading ? <Skeleton rows={6} /> : (events.status === "error" || avail.status === "error") ? <ErrorBox retry={() => { events.reload(); avail.reload(); }} /> : (
            <div className="cal__grid" role="grid">
              {WEEK.map((w, i) => <div key={w} className={`cal__dow${i === 0 ? " is-sun" : ""}`} role="columnheader">{w}</div>)}
              {cells.map((date, i) => {
                if (!date) return <div key={`b${i}`} className="cal__blank" />;
                const x = on(date);
                return (
                  <button key={date} role="gridcell" className={`cal__cell${date === today() ? " is-today" : ""}${date === sel ? " is-sel" : ""}`}
                    data-mine={x.mine?.status || ""} aria-label={`${koDate(date)}${x.sd.length ? `, ${x.sd.map((s) => `${s.day_no}회차 촬영`).join(", ")}` : ""}${x.ev.length ? `, 일정 ${x.ev.length}개` : ""}, 가능 ${x.ok.length}명`}
                    onClick={() => (mode === "mine" ? tapMine(date) : setSel(date))}>
                    <span className="cal__num mono">{Number(date.slice(8))}</span>
                    {x.sd.map((s) => <span key={s.id} className="chip chip--shoot">{s.day_no}회차</span>)}
                    {x.ev.slice(0, 2).map((e) => <span key={e.id} className="chip">{e.title}</span>)}
                    {x.ev.length > 2 && <span className="chip chip--more">+{x.ev.length - 2}</span>}
                    {mode === "mine" && x.mine ? <span className={`avail avail--${x.mine.status === "가능" ? "ok" : x.mine.status === "불가" ? "no" : "maybe"}`}>{x.mine.status}</span>
                      : (x.ok.length > 0 || x.no.length > 0) && <span className="cal__tally mono">{x.ok.length}<span className="muted">/{x.ok.length + x.no.length}</span></span>}
                  </button>
                );
              })}
            </div>
          )}
          <p className="muted cal__legend">칸 아래 숫자는 그날 되는 사람 수 / 답한 사람 수예요.</p>
        </section>

        <aside className="side">
          {mode === "view" && (
            <section className="card" aria-labelledby="sel-h">
              <div className="side__head">
                <h2 id="sel-h">{koDate(sel)}</h2>
                {(day.ev.length > 0 || day.sd.length > 0) && <button className="btn btn--sm btn--quiet" onClick={copyDay}><Icon name="copy" size={16} /> 이날 복사</button>}
              </div>
              {day.sd.map((s) => <a key={s.id} className="sideitem sideitem--shoot" href={`${base}/directing/callsheet/${s.id}`}><Icon name="sheet" size={18} /> {s.day_no}회차 촬영 <span className={`tag ${s.status === "확정" ? "tag--ok" : "tag--draft"}`}>{s.status}</span></a>)}
              {day.ev.length === 0 && day.sd.length === 0 && <p className="muted">이날 잡힌 일정이 없어요.</p>}
              <ul className="sidelist">
                {day.ev.map((e) => (
                  <li key={e.id} className="sideitem">
                    <span className="mono">{e.start_time || "종일"}</span>
                    <span><span className="strong">{e.title}</span> <span className="muted">{e.kind}{e.place ? `, ${e.place}` : ""}</span></span>
                    <span className="sideitem__tools">
                      <button className="iconbtn iconbtn--sm" aria-label={`${e.title} 복사`} onClick={() => copyText(`[${project.name}] ${koDate(e.date)} ${eventLine(e)}`, "일정을 복사했어요")}><Icon name="copy" size={16} /></button>
                      <button className="iconbtn iconbtn--sm" aria-label={`${e.title} 내 캘린더에 넣기`} onClick={() => saveIcs(e.title, project.name, [eventToCal(project.name, e)])}><Icon name="calendar" size={16} /></button>
                      <a className="iconbtn iconbtn--sm" aria-label={`${e.title} 구글 캘린더에 넣기`} href={googleCalUrl(eventToCal(project.name, e))} target="_blank" rel="noreferrer"><span className="gcal">G</span></a>
                      <Confirm label={`${e.title} 지우기`} onYes={() => events.remove(e.id).catch(() => toast("지우지 못했어요."))} />
                    </span>
                  </li>
                ))}
              </ul>
              {(day.ok.length > 0 || day.no.length > 0) && (
                <p className="sideavail"><span className="avail avail--ok">가능</span> {day.ok.map((a) => a.person_name).join(", ") || "없음"}<br /><span className="avail avail--no">불가</span> {day.no.map((a) => a.person_name).join(", ") || "없음"}</p>
              )}
              <form className="stack" onSubmit={addEvent}>
                <h3>이날 일정 추가</h3>
                <input className="input" aria-label="일정 이름" placeholder="예: 배우 리딩" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
                <div className="row-form">
                  <select className="input" aria-label="종류" value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>{KINDS.map((k) => <option key={k}>{k}</option>)}</select>
                  <input className="input mono" type="time" aria-label="시작 시간" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
                </div>
                <input className="input" aria-label="장소" placeholder="장소 (선택)" value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} />
                <button className="btn btn--primary">일정 넣기</button>
              </form>
            </section>
          )}
          <section className="card" aria-labelledby="best-h">
            <h2 id="best-h">모이기 좋은 날 <span className="tag tag--draft">초안</span></h2>
            {people.length === 0 ? (
              <p className="muted">아직 아무도 가능일을 입력하지 않았어요. 팀에게 링크를 보내고 ‘내 가능일 입력’에서 날짜를 눌러 달라고 하세요.</p>
            ) : best.length === 0 ? (
              <p className="muted">이번 달에는 가능하다고 한 날이 없어요.</p>
            ) : (
              <ol className="best">
                {best.map((b) => (
                  <li key={b.d}><button className="best__item" onClick={() => { setMode("view"); setSel(b.d); }}><span>{koDate(b.d)}</span><span className="mono"><span className="strong">{b.ok}</span>/{people.length}명</span></button></li>
                ))}
              </ol>
            )}
            <p className="muted small">답한 {people.length}명 기준이에요. 날짜를 정했으면 일촬표를 만들어 확정하세요.</p>
          </section>
        </aside>
      </div>
    </main>
  );
}
