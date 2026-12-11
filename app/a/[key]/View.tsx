"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { actorClient } from "@/lib/supabase";
import type { CastCall, Row } from "@/lib/types";
import { koDate, shortDate, today } from "@/lib/schedule";
import { BUCKET } from "@/lib/files";
import { distanceLabel, MAX_SPOTS } from "@/lib/parking";
import { longMap, secure, shortMap } from "@/lib/maplink";
import { supplyLine } from "@/lib/supplies";
import type { Nearby } from "@/lib/nearby";
import { NearbyList } from "@/components/NearbyList";
import type { Supply } from "@/lib/types";
import { propNames } from "@/lib/props";
import { copyText, Empty, ErrorBox, Skeleton } from "@/components/ui";
import { saveIcs, type CalItem } from "@/lib/kakao";
import { Icon } from "@/components/Icon";
import { Logo } from "@/components/Logo";
import { WhoAreYou } from "@/components/WhoAreYou";
import { Loader } from "@/components/Loader";
import { InstallHint } from "@/components/InstallHint";
import { readCache, writeCache } from "@/lib/data";
import { FileViewer } from "@/components/FileViewer";
import { readViewer, saveViewer, viewerHeader, watermarkText, type Viewer } from "@/lib/viewer";

type Day = { day_no: number; date: string | null; status: string; title?: string; call_time?: string; assembly?: string; assembly_address?: string; parking?: string; notice?: string; prep?: string; props_list?: string; rows?: Row[]; cast?: CastCall[] };
type Spot = { name: string; address?: string; distance?: number; url?: string; chosen?: boolean; note?: string };
type Person = { name: string; dept: string; role?: string; character?: string };
type View = {
  project: { name: string };
  people: Person[];
  days: Day[];
  locations: { name: string; address?: string; spot?: Spot | null; spots?: Spot[]; supplies?: Supply[]; nearby?: Nearby | null }[];
  scenes: { scene_no: string; place?: string; props?: string; cast?: string[] }[];
  files: { name: string; path: string; kind: string; mime?: string | null; scene_no?: string | null; created_at: string }[];
  me?: { known: boolean; dept?: string; script: boolean; board: boolean } | null;
};
type FileItem = View["files"][number];

const mapUrl = longMap;
const placeQuery = (l: { name: string; address?: string }) => (l.address ? `${l.name} ${l.address}` : l.name);
/** Up to two spots, the confirmed one first (older servers send only one). */
const spotsOf = (l: View["locations"][number]) => (l.spots?.length ? l.spots : l.spot ? [l.spot] : []).slice(0, MAX_SPOTS);

export default function PersonalPage() {
  const { key } = useParams<{ key: string }>();
  const [who, setWho] = useState<Viewer | null | undefined>(undefined);
  /** The typed name rides on every request: the server decides which files that name may open. */
  const db = useMemo(() => actorClient(key, who ? viewerHeader(who.name) : undefined), [key, who]);
  const [v, setV] = useState<View | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [view, setView] = useState<FileItem | null>(null);

  /** The server only sends what the picked team may see, so reload whenever the team changes. */
  const load = useCallback(async () => {
    if (!who) return;
    // Show this person's last-seen schedule at once (weak signal on set), then refresh it.
    const ck = `actor.${who.name}`;
    const cached = readCache<View>(key, ck);
    if (cached) { setV(cached); setState("ok"); }
    const { data, error } = await db.rpc("actor_view", { p_key: key, p_name: who.name });
    if (error) { if (!cached) setState("error"); return; }
    if (!data) return setState("missing");
    writeCache(key, ck, data);
    setV(data as View); setState("ok");
  }, [db, key, who]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { setWho(readViewer(key)); }, [key]);
  useEffect(() => { if (who) db.rpc("register_viewer", { p_key: key, p_name: who.name }).then(() => {}); }, [who, db, key]);
  useEffect(() => {
    if (!v?.files.length) return;
    db.storage.from(BUCKET).createSignedUrls(v.files.map((f) => f.path), 3600).then(({ data }) => {
      const o: Record<string, string> = {}; (data || []).forEach((d) => { if (d.path && d.signedUrl) o[d.path] = d.signedUrl; }); setUrls(o);
    });
  }, [v, db]);

  const enter = (p: Viewer | null) => { saveViewer(key, p); setWho(p); setV(null); setState("loading"); };

  if (who === undefined) return null;
  if (!who) return <WhoAreYou title="처음 한 번만 알려 주세요" body="이름을 적으면 내 일정과 로케, 소품, 대본이 나와요. 연락처에 올라간 이름 그대로 적어 주세요." onDone={enter} />;
  if (state === "loading") return <main className="page"><Loader label="내 일정을 불러오는 중" /></main>;
  if (state === "error") return <main className="page"><ErrorBox retry={load} /></main>;
  if (state === "missing" || !v) return <main className="page"><Empty title="이 링크로는 작품을 찾을 수 없어요" body="연출팀에게 개인용 링크를 다시 받아 주세요." /></main>;

  const found = v.people.find((p) => p.name === who.name);
  const me: Person = { name: who.name, dept: v.me?.dept || found?.dept || "", role: found?.role, character: found?.character };
  const actor = me.dept === "배우";
  /** The directing team sees the whole prep memo; everyone else only which props there are. */
  const director = me?.dept === "연출부";
  /** The sound mixer only gets call times and locations, as the directing team asked: no stay or notes. */
  const brief = me?.dept === "동시녹음";
  const hidesStay = (t?: string) => !!t && /호텔|숙소|숙박/.test(t);
  const isMine = (names: string[] = []) => !!me && actor && names.some((n) => n === me.name || (!!me.character && n === me.character));
  const myCall = (d: Day) => (actor ? (d.cast || []).find((c) => c.name === me!.name || (!!me!.character && c.character === me!.character)) : undefined);
  const calOf = (d: Day): CalItem => {
    const c = myCall(d);
    const assembly = brief && hidesStay(d.assembly) ? "" : d.assembly;
    return { uid: `a-${d.day_no}-${v.project.name}`, title: `[${v.project.name}] ${d.day_no}회차 촬영`, date: d.date || "", start: c?.call || d.call_time || null,
      place: (brief && hidesStay(d.assembly_address) ? "" : d.assembly_address) || assembly || null, note: [assembly && `집합 ${assembly}`, (c?.call || d.call_time) && `콜타임 ${c?.call || d.call_time}`].filter(Boolean).join("\n") };
  };
  const upcoming = v.days.filter((d) => !d.date || d.date >= today());
  const days = actor ? upcoming.filter((d) => myCall(d) || (d.rows || []).some((r) => isMine(r.cast))) : upcoming;
  const sceneOf = (no?: string) => v.scenes.find((s) => s.scene_no === no);
  const placesOf = (d: Day) => {
    const text = [d.title, d.assembly, ...(d.rows || []).map((r) => r.place)].filter(Boolean).join(" ");
    return v.locations.filter((l) => text.includes(l.name) || (d.rows || []).some((r) => r.place && l.name.includes(r.place)));
  };
  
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
        {(
          <>
            <div className="page__head page__head--row">
              <div>
                <h1>{me.name}{actor ? " 배우님" : "님"}</h1>
                {(me.character || (me.role && me.role !== me.dept)) && <p className="muted">{me.character ? `${me.character} 역` : me.role}</p>}
              </div>
              <button className="btn btn--sm btn--quiet" onClick={() => enter(null)}><Icon name="back" size={16} /> 전으로 돌아가기</button>
            </div>

            <InstallHint />
            <section className="group" aria-labelledby="dd">
              <div className="side__head">
                <h2 id="dd">회차 일정</h2>
                {days.some((d) => d.date) && <button className="btn btn--sm" onClick={() => saveIcs(`${v.project.name} 내 일정`, v.project.name, days.filter((d) => d.date).map(calOf))}><Icon name="calendar" size={16} /> 전부 내 캘린더에 넣기</button>}
              </div>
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
                    const text = [`[${v.project.name}] ${d.day_no}회차 ${koDate(d.date)}`, `${c ? "내 콜타임" : "콜타임"} ${c?.call || d.call_time || "미정"}`,
                      assembly && `집합 ${assembly}${d.assembly_address ? ` (${d.assembly_address})` : ""}`, places.length && `촬영 장소 ${places.map((l) => l.name + (l.address ? ` (${l.address})` : "")).join(", ")}`,
                      scenes.length && `촬영 ${scenes.map((r) => `${r.start} S#${r.scene_no}`).join(", ")}`, props && `${director ? "준비할 것" : "소품"} ${props}`].filter(Boolean).join("\n");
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
                        <div className="btnrow pday__tools">
                          <button className="btn btn--sm" onClick={() => copyText(text, "복사했어요. 카톡에 붙여 넣으면 돼요.")}><Icon name="copy" size={16} /> 복사</button>
                          {d.date && <button className="btn btn--sm btn--quiet" onClick={() => saveIcs(`${v.project.name} ${d.day_no}회차`, v.project.name, [calOf(d)])}><Icon name="calendar" size={16} /> 내 캘린더에 넣기</button>}
                        </div>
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
                        {spotsOf(l).map((s, i) => <span key={i} className="ploc__park"><Icon name="car" size={16} /> 주차{spotsOf(l).length > 1 ? ` ${i + 1}` : ""}: {s.name}{s.distance ? ` (${distanceLabel(s.distance)})` : ""}{s.chosen ? " 확정" : ""}</span>)}
                        {l.supplies?.length ? (
                          <ul className="sup__list ploc__sup" aria-label={`${l.name} 식사·물·간식`}>
                            {l.supplies.map((s, i) => <li key={i}><span className="sup__what">{s.what}</span><span className="sup__when">{s.when || "시간 미정"}</span><span className="sup__where">{[s.where, s.who && `${s.who} 준비`].filter(Boolean).join(", ") || "장소 미정"}</span></li>)}
                          </ul>
                        ) : null}
                        <NearbyList n={l.nearby} compact />
                      </div>
                      <span className="ploc__tools">
                        <button className="btn btn--sm btn--quiet" onClick={async () => {
                          const sp = spotsOf(l);
                          const [m, ...su] = await Promise.all([shortMap(key, placeQuery(l)), ...sp.map((s) => (s.url ? Promise.resolve(secure(s.url)!) : shortMap(key, s.address ? `${s.name} ${s.address}` : s.name)))]);
                          copyText([l.name, l.address, `지도: ${m}`, ...sp.map((s, i) => `주차${sp.length > 1 ? ` ${i + 1}` : ""}: ${s.name}${s.chosen ? " (확정)" : ""} ${su[i]}`), ...(l.supplies?.length ? ["", ...l.supplies.map(supplyLine)] : [])].filter((x) => x !== undefined && x !== null).join("\n"), "로케 정보를 복사했어요");
                        }}><Icon name="copy" size={16} /> 복사</button>
                        <a className="btn btn--sm btn--quiet" href={mapUrl(l.address || l.name)} target="_blank" rel="noreferrer"><Icon name="map" size={16} /> 지도</a>
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section className="group" aria-labelledby="sc">
              <h2 id="sc">대본·콘티</h2>
              {!v.me ? <p className="muted">연출팀 명단에 이름이 확인되면 대본과 콘티가 보여요. 이름을 연락처와 똑같이 적었는지 확인해 주세요.</p>
                : !v.me.script && !v.me.board ? <p className="muted">대본과 콘티를 볼 권한이 아직 없어요. 필요하면 연출팀에 말해 주세요.</p>
                : v.files.length === 0 ? <p className="muted">아직 올라온 대본이나 콘티가 없어요.</p> : (
                <ul className="filelist">
                  {v.files.map((f) => (
                    <li key={f.path} className="filerow filerow--actor">
                      <Icon name={f.kind === "콘티" ? "camera" : "sheet"} />
                      <button type="button" className="filerow__name filerow__open" onClick={() => setView(f)} disabled={!urls[f.path]}>{f.kind === "콘티" && f.scene_no ? `S#${f.scene_no} ` : ""}{f.name}</button>
                      <span className="tag">{f.kind}</span>
                      <span className="muted mono">{shortDate(f.created_at.slice(0, 10))}</span>
                    </li>
                  ))}
                </ul>
              )}
              <p className="muted small">열거나 내려받으면 내 이름이 워터마크로 찍혀요. 밖으로 보내지 말아 주세요.</p>
            </section>
          </>
        )}
      </main>
      {view && urls[view.path] && <FileViewer doc={{ name: view.name, url: urls[view.path], mime: view.mime }} mark={watermarkText({ name: who.name, dept: me.dept })} who={who.name} onClose={() => setView(null)} />}
    </>
  );
}
