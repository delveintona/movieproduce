"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { actorClient } from "@/lib/supabase";
import type { CastCall, Row } from "@/lib/types";
import { koDate, shortDate, today, toMin, WEEK } from "@/lib/schedule";
import { BUCKET } from "@/lib/files";
import { CastTimeline } from "@/components/CastTimeline";
import { Empty, ErrorBox, Skeleton, toast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";

type Day = { day_no: number; date: string | null; status: string; call_time?: string; assembly?: string; assembly_address?: string; parking?: string; sunrise?: string; sunset?: string; weather?: string; notice?: string; place_info?: string; rows?: Row[]; cast?: CastCall[] };
type View = {
  project: { name: string; director?: string };
  actors: { name: string; character?: string }[];
  contacts: { name: string; role: string; phone?: string }[];
  days: Day[];
  events: { title: string; date: string; start_time?: string; kind: string; place?: string }[];
  files: { name: string; path: string; created_at: string }[];
  availability: { person_name: string; date: string; status: string }[];
};
const CYCLE: Record<string, string> = { "": "가능", 가능: "불가", 불가: "미정", 미정: "" };

export default function ActorPage() {
  const { key } = useParams<{ key: string }>();
  const db = useMemo(() => actorClient(key), [key]);
  const [v, setV] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [me, setMe] = useState<{ name: string; character?: string } | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [openDay, setOpenDay] = useState<number | null>(null);
  const [month, setMonth] = useState(() => { const n = new Date(); return { y: n.getFullYear(), m: n.getMonth() }; });

  const load = useCallback(async () => {
    const { data, error } = await db.rpc("actor_view", { p_key: key });
    if (error) return setState("error");
    if (!data) return setState("missing");
    setV(data as View); setState("ok");
  }, [db, key]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { try { const s = localStorage.getItem(`mp.actor.${key}`); if (s) setMe(JSON.parse(s)); } catch {} }, [key]);
  useEffect(() => {
    if (!v?.files.length) return;
    db.storage.from(BUCKET).createSignedUrls(v.files.map((f) => f.path), 3600).then(({ data }) => {
      const o: Record<string, string> = {}; (data || []).forEach((d) => { if (d.path && d.signedUrl) o[d.path] = d.signedUrl; }); setUrls(o);
    });
  }, [v, db]);

  const choose = (a: { name: string; character?: string } | null) => {
    setMe(a);
    if (a) localStorage.setItem(`mp.actor.${key}`, JSON.stringify(a)); else localStorage.removeItem(`mp.actor.${key}`);
  };

  const isMine = (names: string[] = []) => !!me && names.some((n) => n === me.name || (!!me.character && n === me.character));
  const myCall = (d: Day) => (d.cast || []).find((c) => me && (c.name === me.name || (me.character && c.character === me.character)));
  const upcoming = (v?.days || []).filter((d) => !d.date || d.date >= today());
  const myDays = me ? upcoming.filter((d) => myCall(d) || (d.rows || []).some((r) => isMine(r.cast))) : upcoming;
  const next = myDays[0];

  const setAvail = async (date: string) => {
    if (!me || !v) return;
    const cur = v.availability.find((a) => a.date === date && a.person_name === me.name)?.status || "";
    const nextSt = CYCLE[cur];
    setV({ ...v, availability: [...v.availability.filter((a) => !(a.date === date && a.person_name === me.name)), ...(nextSt ? [{ person_name: me.name, date, status: nextSt }] : [])] });
    const { error } = await db.rpc("actor_set_availability", { p_key: key, p_name: me.name, p_date: date, p_status: nextSt });
    if (error) { toast("저장하지 못했어요. 다시 눌러 주세요."); load(); }
  };

  if (state === "loading") return <main className="page"><Skeleton rows={6} /></main>;
  if (state === "error") return <main className="page"><ErrorBox retry={load} /></main>;
  if (state === "missing" || !v) return <main className="page"><Empty title="이 링크로는 작품을 찾을 수 없어요" body="연출팀에게 배우용 링크를 다시 받아 주세요." /></main>;

  const cells = (() => {
    const first = new Date(month.y, month.m, 1).getDay(), n = new Date(month.y, month.m + 1, 0).getDate();
    return [...Array(first).fill(null), ...Array.from({ length: n }, (_, i) => `${month.y}-${String(month.m + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`)];
  })();

  return (
    <>
      <header className="topbar">
        <div className="topbar__in">
          <Logo small />
          <span className="topbar__project">{v.project.name}</span>
          <span className="tag topbar__share">배우용, 보기 전용</span>
        </div>
      </header>
      <main className="page actor">
        {!me ? (
          <section className="card" aria-labelledby="who">
            <h1 id="who">누구세요?</h1>
            <p className="muted">이름을 누르면 내 콜타임과 내 씬만 골라서 보여 드려요. 이 휴대폰에 기억해 둘게요.</p>
            {v.actors.length === 0 ? <p className="muted">아직 배우 명단이 없어요. 연출팀에 알려 주세요.</p> : (
              <ul className="whopick">
                {v.actors.map((a) => <li key={a.name}><button className="btn whopick__btn" onClick={() => choose(a)}><span className="strong">{a.name}</span>{a.character ? <span className="muted">{a.character} 역</span> : null}</button></li>)}
              </ul>
            )}
            <button className="btn btn--quiet" onClick={() => choose({ name: "", character: "" })}>이름 없이 전체 보기</button>
          </section>
        ) : (
          <>
            <div className="page__head page__head--row">
              <div>
                <h1>{me.name ? `${me.name} 배우님` : "전체 일정"}</h1>
                {me.character && <p className="muted">{me.character} 역</p>}
              </div>
              <button className="btn btn--sm btn--quiet" onClick={() => choose(null)}>다른 사람으로 보기</button>
            </div>

            {next ? (() => {
              const c = myCall(next);
              const mine = (next.rows || []).filter((r) => r.type === "scene" && isMine(r.cast));
              return (
                <section className="nextcall" aria-labelledby="nx">
                  <div className="nextcall__top">
                    <h2 id="nx">다음 촬영, {shortDate(next.date)} <span className="muted">{next.day_no}회차</span></h2>
                    {next.status !== "확정" && <span className="tag tag--draft">아직 확정 전</span>}
                  </div>
                  <div className="nextcall__big">
                    <div><span className="nextcall__label">콜타임</span><span className="nextcall__time mono">{c?.call || next.call_time || "미정"}</span></div>
                    {c && <div><span className="nextcall__label">의상</span><span className="mono">{c.costume}</span></div>}
                    {c && <div><span className="nextcall__label">분장</span><span className="mono">{c.makeup}</span></div>}
                    {c && <div><span className="nextcall__label">예상 완료</span><span className="mono">{c.done}</span></div>}
                  </div>
                  {next.assembly && (
                    <p className="nextcall__place"><Icon name="pin" size={18} /> <span>{next.assembly}{next.assembly_address ? ` (${next.assembly_address})` : ""}</span>
                      <a className="btn btn--sm btn--quiet" href={`https://map.naver.com/p/search/${encodeURIComponent(next.assembly_address || next.assembly)}`} target="_blank" rel="noreferrer"><Icon name="map" size={16} /> 지도</a>
                    </p>
                  )}
                  {next.parking && <p className="nextcall__place"><Icon name="car" size={18} /> <span>주차: {next.parking}</span></p>}
                  {mine.length > 0 && (
                    <ul className="myscenes">
                      {mine.map((r) => <li key={r.id}><span className="mono">{r.start}</span><span className="strong">S#{r.scene_no}</span><span>{r.text}</span><span className="muted">{r.place}</span></li>)}
                    </ul>
                  )}
                  {next.notice && <p className="draftnote">{next.notice}</p>}
                </section>
              );
            })() : <Empty title="잡힌 촬영이 아직 없어요" body="일촬표가 나오면 여기에 내 콜타임이 먼저 떠요." />}

            {myDays.length > 1 && (
              <section className="group" aria-labelledby="alld">
                <h2 id="alld">앞으로 촬영</h2>
                <ul className="daylist">
                  {myDays.map((d) => {
                    const c = myCall(d);
                    const open = openDay === d.day_no;
                    return (
                      <li key={d.day_no}>
                        <button className="dayrow dayrow--btn" aria-expanded={open} onClick={() => setOpenDay(open ? null : d.day_no)}>
                          <span className="dayrow__no mono">{d.day_no}회차</span>
                          <span className="dayrow__date">{koDate(d.date)}</span>
                          <span className="mono strong">{c ? `콜 ${c.call}` : d.call_time ? `스태프 콜 ${d.call_time}` : ""}</span>
                          <span className={`tag ${d.status === "확정" ? "tag--ok" : "tag--draft"}`}>{d.status}</span>
                        </button>
                        {open && (
                          <div className="dayopen">
                            <CastTimeline cast={d.cast || []} rows={d.rows || []} />
                            <ul className="myscenes myscenes--all">
                              {(d.rows || []).map((r) => (
                                <li key={r.id} className={r.type === "scene" && isMine(r.cast) ? "is-mine" : ""}>
                                  <span className="mono">{r.start}</span>{r.type === "scene" ? <><span className="strong">S#{r.scene_no}</span><span>{r.text}</span></> : <span className="muted">{r.text}</span>}
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {v.events.length > 0 && (
              <section className="group" aria-labelledby="ev">
                <h2 id="ev">리딩·리허설·회의</h2>
                <ul className="sidelist">
                  {v.events.map((e, i) => <li key={i} className="sideitem sideitem--wide"><span className="mono">{shortDate(e.date)}</span><span><span className="strong">{e.title}</span> <span className="muted">{e.start_time || ""} {e.place || ""}</span></span><span className="tag">{e.kind}</span></li>)}
                </ul>
              </section>
            )}

            {me.name && (
              <section className="group" aria-labelledby="av">
                <h2 id="av">되는 날 알려 주기</h2>
                <p className="muted">날짜를 누를 때마다 가능, 불가, 미정 순서로 바뀌어요. 연출팀이 이걸 보고 일정을 잡아요.</p>
                <div className="cal cal--mini">
                  <header className="cal__head">
                    <button className="iconbtn" aria-label="이전 달" onClick={() => setMonth(({ y, m }) => { const d = new Date(y, m - 1, 1); return { y: d.getFullYear(), m: d.getMonth() }; })}><Icon name="back" /></button>
                    <h2 className="mono">{month.y}. {String(month.m + 1).padStart(2, "0")}</h2>
                    <button className="iconbtn cal__next" aria-label="다음 달" onClick={() => setMonth(({ y, m }) => { const d = new Date(y, m + 1, 1); return { y: d.getFullYear(), m: d.getMonth() }; })}><Icon name="back" /></button>
                  </header>
                  <div className="cal__grid">
                    {WEEK.map((w) => <div key={w} className="cal__dow">{w}</div>)}
                    {cells.map((date, i) => {
                      if (!date) return <div key={`b${i}`} />;
                      const st = v.availability.find((a) => a.date === date && a.person_name === me.name)?.status || "";
                      const shoot = v.days.some((d) => d.date === date);
                      return (
                        <button key={date} className={`cal__cell cal__cell--mini${date === today() ? " is-today" : ""}`} data-mine={st} disabled={date < today()} onClick={() => setAvail(date)} aria-label={`${koDate(date)} ${st || "미입력"}`}>
                          <span className="cal__num mono">{Number(date.slice(8))}</span>
                          {shoot && <span className="chip chip--shoot">촬영</span>}
                          {st && <span className={`avail avail--${st === "가능" ? "ok" : st === "불가" ? "no" : "maybe"}`}>{st}</span>}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </section>
            )}

            <section className="group" aria-labelledby="sc">
              <h2 id="sc">대본</h2>
              {v.files.length === 0 ? <p className="muted">아직 올라온 대본이 없어요.</p> : (
                <ul className="filelist">
                  {v.files.map((f, i) => <li key={f.path} className="filerow filerow--actor"><Icon name="sheet" /><a className="filerow__name" href={urls[f.path]} target="_blank" rel="noreferrer">{f.name}</a>{i === 0 && <span className="tag tag--ok">최신</span>}</li>)}
                </ul>
              )}
            </section>

            {v.contacts.length > 0 && (
              <section className="group" aria-labelledby="ct">
                <h2 id="ct">궁금하면 연락하세요</h2>
                <ul className="people">
                  {v.contacts.map((c, i) => (
                    <li key={i} className="person">
                      <div className="person__who"><span className="strong">{c.name}</span><span className="muted">{c.role}</span></div>
                      {c.phone ? <a className="person__phone mono" href={`tel:${c.phone.replace(/\D/g, "")}`}><Icon name="phone" size={18} /> {c.phone}</a> : <span />}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </main>
    </>
  );
}
