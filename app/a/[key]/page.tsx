"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { actorClient } from "@/lib/supabase";
import type { CastCall, Row } from "@/lib/types";
import { koDate, shortDate, today } from "@/lib/schedule";
import { BUCKET } from "@/lib/files";
import { distanceLabel } from "@/lib/parking";
import { propNames } from "@/lib/props";
import { Empty, ErrorBox, Skeleton } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";

type Day = { day_no: number; date: string | null; status: string; title?: string; call_time?: string; assembly?: string; assembly_address?: string; parking?: string; notice?: string; prep?: string; props_list?: string; rows?: Row[]; cast?: CastCall[] };
type Spot = { name: string; address?: string; distance?: number };
type Person = { name: string; dept: string; role?: string; character?: string };
type View = {
  project: { name: string };
  people: Person[];
  days: Day[];
  locations: { name: string; address?: string; spot?: Spot | null }[];
  scenes: { scene_no: string; place?: string; props?: string; cast?: string[] }[];
  files: { name: string; path: string; created_at: string }[];
};

/** Job names as the crew says them. */
const TEAM: Record<string, string> = { 연출부: "연출팀", 제작부: "제작팀", 촬영부: "촬영팀", 조명부: "조명팀", 미술부: "미술팀", "분장·의상": "분장·의상", 동시녹음: "동시녹음", 배우: "배우", 기타: "그 밖의 스태프" };
const ORDER = ["배우", "연출부", "촬영부", "동시녹음", "조명부", "미술부", "분장·의상", "제작부", "기타"];
const mapUrl = (q: string) => `https://map.naver.com/p/search/${encodeURIComponent(q)}`;

export default function PersonalPage() {
  const { key } = useParams<{ key: string }>();
  const db = useMemo(() => actorClient(key), [key]);
  const [v, setV] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [me, setMe] = useState<Person | null>(null);
  const [team, setTeam] = useState<string | null>(null);
  const [urls, setUrls] = useState<Record<string, string>>({});

  /** The server only sends what the picked team may see, so reload whenever the team changes. */
  const load = useCallback(async () => {
    const { data, error } = await db.rpc("actor_view", { p_key: key, p_dept: me?.dept || null });
    if (error) return setState("error");
    if (!data) return setState("missing");
    setV(data as View); setState("ok");
  }, [db, key, me?.dept]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    try { const s = localStorage.getItem(`mp.actor.${key}`); const p = s ? JSON.parse(s) : null; if (p?.name && p?.dept) setMe(p); } catch {}
  }, [key]);
  useEffect(() => {
    if (!v?.files.length) return;
    db.storage.from(BUCKET).createSignedUrls(v.files.map((f) => f.path), 3600).then(({ data }) => {
      const o: Record<string, string> = {}; (data || []).forEach((d) => { if (d.path && d.signedUrl) o[d.path] = d.signedUrl; }); setUrls(o);
    });
  }, [v, db]);

  const choose = (p: Person | null) => {
    setMe(p); setTeam(null);
    if (p) localStorage.setItem(`mp.actor.${key}`, JSON.stringify(p)); else localStorage.removeItem(`mp.actor.${key}`);
  };

  if (state === "loading") return <main className="page"><Skeleton rows={6} /></main>;
  if (state === "error") return <main className="page"><ErrorBox retry={load} /></main>;
  if (state === "missing" || !v) return <main className="page"><Empty title="이 링크로는 작품을 찾을 수 없어요" body="연출팀에게 개인용 링크를 다시 받아 주세요." /></main>;

  const actor = me?.dept === "배우";
  /** The directing team sees the whole prep memo; everyone else only which props there are. */
  const director = me?.dept === "연출부";
  /** The sound mixer only gets call times and locations, as the directing team asked: no stay or notes. */
  const brief = me?.dept === "동시녹음";
  const hidesStay = (t?: string) => !!t && /호텔|숙소|숙박/.test(t);
  const isMine = (names: string[] = []) => !!me && actor && names.some((n) => n === me.name || (!!me.character && n === me.character));
  const myCall = (d: Day) => (actor ? (d.cast || []).find((c) => c.name === me!.name || (!!me!.character && c.character === me!.character)) : undefined);
  const upcoming = v.days.filter((d) => !d.date || d.date >= today());
  const days = actor ? upcoming.filter((d) => myCall(d) || (d.rows || []).some((r) => isMine(r.cast))) : upcoming;
  const sceneOf = (no?: string) => v.scenes.find((s) => s.scene_no === no);
  const placesOf = (d: Day) => {
    const text = [d.title, d.assembly, ...(d.rows || []).map((r) => r.place)].filter(Boolean).join(" ");
    return v.locations.filter((l) => text.includes(l.name) || (d.rows || []).some((r) => r.place && l.name.includes(r.place)));
  };
  const teams = ORDER.filter((t) => v.people.some((p) => p.dept === t)).concat([...new Set(v.people.map((p) => p.dept))].filter((t) => !ORDER.includes(t)));

  return (
    <>
      <header className="topbar">
        <div className="topbar__in">
          <Logo small />
          <span className="topbar__project">{v.project.name}</span>
          <span className="tag topbar__share">개인용, 보기 전용</span>
        </div>
      </header>
      <main className="page actor">
        {!me ? (
          <section className="card" aria-labelledby="who">
            {!team ? (
              <>
                <h1 id="who">어느 팀이세요?</h1>
                <p className="muted">팀을 고르면 이름이 나와요. 한 번 고르면 이 휴대폰이 기억해요.</p>
                {teams.length === 0 ? <p className="muted">아직 명단이 없어요. 연출팀에 알려 주세요.</p> : (
                  <ul className="whopick">
                    {teams.map((t) => <li key={t}><button className="btn whopick__btn" onClick={() => setTeam(t)}><span className="strong">{TEAM[t] || t}</span></button></li>)}
                  </ul>
                )}
              </>
            ) : (
              <>
                <button className="btn btn--sm btn--quiet whoback" onClick={() => setTeam(null)}><Icon name="back" size={16} /> 팀 다시 고르기</button>
                <h1 id="who">{TEAM[team] || team}</h1>
                <p className="muted">내 이름을 눌러 주세요.</p>
                <ul className="whopick">
                  {v.people.filter((p) => p.dept === team).map((p) => (
                    <li key={p.name}><button className="btn whopick__btn" onClick={() => choose(p)}><span className="strong">{p.name}</span>{p.character ? <span className="muted">{p.character} 역</span> : p.role && p.role !== p.dept ? <span className="muted">{p.role}</span> : null}</button></li>
                  ))}
                </ul>
              </>
            )}
          </section>
        ) : (
          <>
            <div className="page__head page__head--row">
              <div>
                <h1>{me.name}{actor ? " 배우님" : "님"}</h1>
                {(me.character || (me.role && me.role !== me.dept)) && <p className="muted">{me.character ? `${me.character} 역` : me.role}</p>}
              </div>
              <button className="btn btn--sm btn--quiet" onClick={() => { const t = me.dept; choose(null); setTeam(t); }}><Icon name="back" size={16} /> 전으로 돌아가기</button>
            </div>

            <section className="group" aria-labelledby="dd">
              <h2 id="dd">회차 일정</h2>
              {days.length === 0 ? <p className="muted">{actor ? "아직 내 촬영이 잡히지 않았어요." : "아직 잡힌 촬영이 없어요."}</p> : (
                <ul className="pdays">
                  {days.map((d) => {
                    const c = myCall(d);
                    const places = placesOf(d);
                    const scenes = (d.rows || []).filter((r) => r.type === "scene" && (!actor || isMine(r.cast)));
                    const mineProps = actor ? scenes.map((r) => { const p = sceneOf(r.scene_no)?.props; return p ? `S#${r.scene_no} ${p}` : ""; }).filter(Boolean) : [];
                    const dayProps = director ? d.prep || "" : propNames(d.props_list);
                    const props = director ? [...mineProps, dayProps].filter(Boolean).join("\n") : propNames([...mineProps.map((m) => m.replace(/^S#\S+\s*/, "")), dayProps].join(", "));
                    const assembly = brief && hidesStay(d.assembly) ? "" : d.assembly;
                    return (
                      <li key={d.day_no} className="pday">
                        <div className="pday__top">
                          <h3><span className="mono">{d.day_no}회차</span> {koDate(d.date)}</h3>
                          {d.status !== "확정" && <span className="tag tag--draft">아직 확정 전</span>}
                        </div>
                        <div className="pday__call">
                          <span className="nextcall__label">{c ? "내 콜타임" : "콜타임"}</span>
                          <span className="nextcall__time mono">{c?.call || d.call_time || "미정"}</span>
                          {c?.etc && <span className="muted">{c.etc}</span>}
                        </div>
                        {assembly && (
                          <p className="pday__line"><Icon name="pin" size={18} /><span>집합: {assembly}{d.assembly_address ? ` (${d.assembly_address})` : ""}</span>
                            {d.assembly_address && <a className="btn btn--sm btn--quiet" href={mapUrl(d.assembly_address)} target="_blank" rel="noreferrer"><Icon name="map" size={16} /> 지도</a>}
                          </p>
                        )}
                        {places.length > 0 && <p className="pday__line"><Icon name="camera" size={18} /><span>촬영 장소: {places.map((l) => l.name).join(", ")}</span></p>}
                        {scenes.length > 0 && (
                          <ul className="myscenes myscenes--all">
                            {scenes.map((r) => <li key={r.id} className={isMine(r.cast) ? "is-mine" : ""}><span className="mono">{r.start}</span><span className="strong">S#{r.scene_no}</span><span>{r.text}</span></li>)}
                          </ul>
                        )}
                        {props && <div className="pday__prep"><span className="strong">{director ? "준비할 것" : "소품"}</span><p>{props}</p></div>}
                        {d.notice && !brief && <p className="draftnote">{d.notice}</p>}
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {v.locations.length > 0 && (
              <section className="group" aria-labelledby="lc">
                <h2 id="lc">로케 위치</h2>
                <ul className="plocs">
                  {v.locations.map((l) => (
                    <li key={l.name} className="ploc">
                      <div className="ploc__main">
                        <span className="strong">{l.name}</span>
                        {l.address && <span className="muted">{l.address}</span>}
                        {l.spot?.name && <span className="ploc__park"><Icon name="car" size={16} /> 주차: {l.spot.name}{l.spot.distance != null ? ` (${distanceLabel(l.spot.distance)})` : ""}</span>}
                      </div>
                      <a className="btn btn--sm btn--quiet" href={mapUrl(l.address || l.name)} target="_blank" rel="noreferrer"><Icon name="map" size={16} /> 지도</a>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="group" aria-labelledby="sc">
              <h2 id="sc">대본</h2>
              {v.files.length === 0 ? <p className="muted">아직 올라온 대본이 없어요.</p> : (
                <ul className="filelist">
                  {v.files.map((f, i) => <li key={f.path} className="filerow filerow--actor"><Icon name="sheet" /><a className="filerow__name" href={urls[f.path]} target="_blank" rel="noreferrer">{f.name}</a>{i === 0 && <span className="tag tag--ok">최신</span>}<span className="muted mono">{shortDate(f.created_at.slice(0, 10))}</span></li>)}
                </ul>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
