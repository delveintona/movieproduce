"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { askAI, useProject, useRows } from "@/lib/data";
import type { Cut, DayData, Location, Person, Row, Scene, ShootDay } from "@/lib/types";
import { DEFAULT_RULES, draftCastCalls, draftTimetable, koDate, shortDate, sunTimes, toMin, toTime, uid } from "@/lib/schedule";
import { CallSheetPaper } from "@/components/CallSheetPaper";
import { CastTimeline, callMessage } from "@/components/CastTimeline";
import { printDoc, type Orient } from "@/lib/print";
import { savePdf } from "@/lib/pdf";
import { Comments } from "@/components/Comments";
import { Confirm, copyText, Empty, ErrorBox, Field, Skeleton, toast } from "@/components/ui";
import { dayNotice, dayToCal, saveIcs } from "@/lib/kakao";
import { Icon } from "@/components/Icon";
import { propNames } from "@/lib/props";
import { findParking, orderedSpots, parkingLine, type ParkingSpot } from "@/lib/parking";
const parkText = (spots?: ParkingSpot[] | null) => { const o = orderedSpots(spots); return (o[0]?.chosen ? o.slice(0, 1) : o.slice(0, 2)).map(parkingLine).join(" / "); };

export default function CallSheetEditor() {
  const { id } = useParams<{ id: string }>();
  const { db, project, base } = useProject();
  const router = useRouter();
  const scenes = useRows<Scene>("scenes", [{ col: "sort" }, { col: "created_at" }]);
  const cuts = useRows<Cut>("cuts", [{ col: "sort" }, { col: "cut_no" }]);
  const people = useRows<Person>("people", [{ col: "sort" }, { col: "created_at" }]);
  const locs = useRows<Location>("locations");

  const [day, setDay] = useState<ShootDay | null>(null);
  const [state, setState] = useState<"loading" | "ok" | "missing" | "error">("loading");
  const [view, setView] = useState<"edit" | "paper">("edit");
  const [saved, setSaved] = useState<"idle" | "saved" | "saving" | "dirty">("idle");
  // "저장됨" fades out a moment after the save lands
  useEffect(() => { if (saved !== "saved") return; const t = setTimeout(() => setSaved("idle"), 2200); return () => clearTimeout(t); }, [saved]);
  const [aiBusy, setAiBusy] = useState("");
  const [orient, setOrient] = useState<Orient>("portrait");
  const print = (o: Orient) => { setOrient(o); printDoc(o); };
  const printRef = useRef<HTMLDivElement>(null);
  const [pdfBusy, setPdfBusy] = useState(false);
  const pdf = async (o: Orient) => {
    if (!printRef.current || !day || pdfBusy) return;
    setPdfBusy(true); setOrient(o);
    try { await savePdf(printRef.current, o, `${project.name} ${day.day_no}회차 일촬표${day.date ? ` ${day.date}` : ""}`); toast("PDF를 저장했어요."); }
    catch { toast("PDF를 만들지 못했어요. 인쇄 버튼으로 ‘PDF로 저장’을 해 주세요."); }
    finally { setPdfBusy(false); }
  };
  const [parkBusy, setParkBusy] = useState(false);

  const load = useCallback(async () => {
    setState("loading");
    const { data, error } = await db.from("shoot_days").select("*").eq("id", id).maybeSingle();
    if (error) return setState("error");
    if (!data) return setState("missing");
    setDay({ ...data, data: data.data || {} } as ShootDay);
    setState("ok");
  }, [db, id]);
  useEffect(() => { load(); }, [load]);

  // autosave, 700ms after the last change
  const timer = useRef<any>(null);
  const persist = (next: ShootDay) => {
    setSaved("dirty");
    clearTimeout(timer.current);
    timer.current = setTimeout(async () => {
      setSaved("saving");
      const { error } = await db.from("shoot_days").update({ day_no: next.day_no, date: next.date, status: next.status, data: next.data, updated_at: new Date().toISOString() }).eq("id", next.id);
      if (error) { setSaved("dirty"); toast("저장하지 못했어요. 인터넷 연결을 확인해 주세요."); } else setSaved("saved");
    }, 700);
  };
  const patchDay = (p: Partial<ShootDay>) => setDay((cur) => { if (!cur) return cur; const n = { ...cur, ...p }; persist(n); return n; });
  const patch = (p: Partial<DayData>) => setDay((cur) => { if (!cur) return cur; const n = { ...cur, data: { ...cur.data, ...p } }; persist(n); return n; });

  const d = day?.data || {};

  /** Picking a known location also brings its address and nearest parking along. */
  const pickAssembly = (name: string) => {
    const l = locs.rows.find((x) => x.name === name.trim());
    const p: Partial<DayData> = { assembly: name };
    if (l?.address && !d.assembly_address) p.assembly_address = l.address;
    if (l?.parking_spots?.length && !d.parking) p.parking = parkText(l.parking_spots);
    patch(p);
  };
  const fillParking = async () => {
    const l = locs.rows.find((x) => x.name === (d.assembly || "").trim() || (d.assembly_address && x.address === d.assembly_address));
    let spots = l?.parking_spots || [];
    if (!spots.length) {
      setParkBusy(true);
      const r = await findParking(d.assembly_address || l?.address || "", d.assembly || "");
      setParkBusy(false);
      if (r.error || !r.data) return toast(r.error || "주차장을 찾지 못했어요.");
      spots = r.data;
      if (l) locs.update(l.id, { parking_spots: spots } as any).catch(() => {});
    }
    if (!spots.length) return toast("2km 안에 등록된 주차장이 없어요. 직접 적어 주세요.");
    patch({ parking: parkText(spots) });
    toast("가까운 주차장을 넣었어요.");
  };
  const rules = d.rules || DEFAULT_RULES;
  const picked: Scene[] = useMemo(() => (d.scene_ids || []).map((sid) => scenes.rows.find((s) => s.id === sid)).filter(Boolean) as Scene[], [d.scene_ids, scenes.rows]);
  const placeOf = useCallback((s: Scene) => s.place || locs.rows.find((l) => l.id === s.location_id)?.name || "", [locs.rows]);
  const crew = people.rows.filter((p) => p.dept !== "배우");
  const actors = people.rows.filter((p) => p.dept === "배우");
  const inCast = (p: { name: string }) => (d.cast || []).some((c) => c.name === p.name);
  // Pick actors from 연락처 for this day; a new one starts at the staff call time
  const toggleActor = (p: (typeof actors)[number]) => patch({ cast: inCast(p)
    ? (d.cast || []).filter((c) => c.name !== p.name)
    : [...(d.cast || []), { name: p.name, character: p.character || "", call: d.call_time || "", costume: "", makeup: "", done: "", etc: "" }] });
  const staff = d.staff_ids ? crew.filter((p) => d.staff_ids!.includes(p.id)) : crew;

  const castKeys = useMemo(() => {
    const names: string[] = [];
    (d.rows || []).forEach((r) => (r.cast || []).forEach((n) => { if (!names.includes(n)) names.push(n); }));
    const used = new Set<string>();
    return names.map((n) => { let l = n.slice(0, 1); if (used.has(l)) l = n.slice(0, 2); used.add(l); return { key: n, label: l }; });
  }, [d.rows]);

  // ---- automatic drafts
  const fillAll = (ids = d.scene_ids || []) => {
    const list = ids.map((sid) => scenes.rows.find((s) => s.id === sid)).filter(Boolean) as Scene[];
    const rows = draftTimetable({ callTime: d.call_time || "07:00", shootStart: d.shoot_start || "08:00", scenes: list, cuts: cuts.rows, placeOf, rules });
    const cast = draftCastCalls(rows, people.rows, d.cast);
    const prep = d.prep?.trim() ? d.prep : list.filter((s) => s.props).map((s) => `#${s.scene_no} ${s.props}`).join("\n");
    patch({ scene_ids: ids, rows, cast, prep, wrap: rows[rows.length - 1]?.start });
  };

  // a day made from the command bar arrives with scenes but no timetable: fill it once
  const filledOnce = useRef(false);
  useEffect(() => {
    if (filledOnce.current || !day || scenes.status !== "ok" || cuts.status !== "ok" || people.status !== "ok") return;
    filledOnce.current = true;
    if ((day.data.scene_ids || []).length && !(day.data.rows || []).length) fillAll(day.data.scene_ids);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, scenes.status, cuts.status, people.status]);

  const togglePick = (sid: string) => {
    const ids = d.scene_ids || [];
    const next = ids.includes(sid) ? ids.filter((x) => x !== sid) : [...ids, sid];
    fillAll(next);
  };
  const movePick = (sid: string, dir: -1 | 1) => {
    const ids = [...(d.scene_ids || [])];
    const i = ids.indexOf(sid), j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    fillAll(ids);
  };

  const aiPolish = async () => {
    if (!picked.length) return toast("먼저 오늘 찍을 씬을 골라 주세요.");
    setAiBusy("timetable");
    const { data, error } = await askAI<any[]>("timetable", {
      rows: d.rows, sunset: d.sunset,
      scenes: picked.map((s) => ({ scene_id: s.id, scene_no: s.scene_no, dn: s.dn, ie: s.ie, place: placeOf(s), summary: s.summary, cast: s.cast_names, cuts: cuts.rows.filter((c) => c.scene_id === s.id).map((c) => c.cut_no) })),
    });
    setAiBusy("");
    if (error || !Array.isArray(data)) return toast(error || "AI 답을 읽지 못했어요.");
    const rows: Row[] = data.map((r) => {
      const s = r.scene_id ? picked.find((x) => x.id === r.scene_id) : undefined;
      if (r.type === "scene" && s) {
        const sc = cuts.rows.filter((c) => c.scene_id === s.id);
        return { id: uid(), start: r.start, end: r.end || "", type: "scene", text: r.text || s.summary || "", scene_id: s.id, scene_no: s.scene_no, dn: s.dn, place: placeOf(s), cuts: sc.length || undefined, cast: s.cast_names, order: r.order || sc.map((c) => c.cut_no).join(">"), note: r.note || "", setup: "" };
      }
      return { id: uid(), start: r.start, end: r.end || "", type: "note", text: r.text };
    });
    patch({ rows, cast: draftCastCalls(rows, people.rows, d.cast) });
    toast("AI가 시간표를 다듬었어요. 확인하고 고쳐 주세요.");
  };

  const aiPrep = async () => {
    if (!picked.length) return toast("먼저 오늘 찍을 씬을 골라 주세요.");
    setAiBusy("prep");
    const { data, error } = await askAI<{ prep: string }>("prep", { scenes: picked.map((s) => ({ scene_no: s.scene_no, summary: s.summary, props: s.props, cast: s.cast_names, place: placeOf(s) })) });
    setAiBusy("");
    if (error || !data?.prep) return toast(error || "AI 답을 읽지 못했어요.");
    patch({ prep: data.prep });
  };

  // ---- row editing
  const setRow = (rid: string, p: Partial<Row>) => patch({ rows: (d.rows || []).map((r) => (r.id === rid ? { ...r, ...p } : r)) });
  const delRow = (rid: string) => patch({ rows: (d.rows || []).filter((r) => r.id !== rid) });
  const moveRow = (rid: string, dir: -1 | 1) => {
    const rows = [...(d.rows || [])];
    const i = rows.findIndex((r) => r.id === rid), j = i + dir;
    if (j < 0 || j >= rows.length) return;
    [rows[i], rows[j]] = [rows[j], rows[i]];
    patch({ rows });
  };
  const addRow = () => {
    const last = (d.rows || []).filter((r) => r.text !== "촬영종료").pop();
    const s = last ? toMin(last.end || last.start) : toMin(d.shoot_start || "08:00");
    const row: Row = { id: uid(), start: toTime(s), end: toTime(s + 30), type: "note", text: "" };
    const rows = [...(d.rows || [])];
    const endIdx = rows.findIndex((r) => r.text === "촬영종료");
    endIdx >= 0 ? rows.splice(endIdx, 0, row) : rows.push(row);
    patch({ rows });
  };
  const setCast = (i: number, p: any) => patch({ cast: (d.cast || []).map((c, k) => (k === i ? { ...c, ...p } : c)) });

  const onDate = (date: string) => {
    const s = sunTimes(date);
    setDay((cur) => { if (!cur) return cur; const n = { ...cur, date, data: { ...cur.data, sunrise: s.rise, sunset: s.set } }; persist(n); return n; });
  };

  const removeDay = async () => {
    await db.from("shoot_days").delete().eq("id", id);
    router.push(`${base}/directing/callsheet`);
  };

  if (state === "loading") return <main className="page"><Skeleton rows={6} /></main>;
  if (state === "error") return <main className="page"><ErrorBox retry={load} /></main>;
  if (state === "missing" || !day) return <main className="page"><Empty title="이 일촬표를 찾을 수 없어요" body="지워졌을 수 있어요."><a className="btn" href={`${base}/directing/callsheet`}>목록으로</a></Empty></main>;

  const confirmed = day.status === "확정";

  return (
    <main className="page page--wide">
      <p className="savechip" data-show={saved === "idle" ? undefined : "1"} aria-live="polite">{saved === "saving" || saved === "dirty" ? "저장 중" : "저장됨"}</p>
      <div className="sheethead">
        <a className="back" href={`${base}/directing/callsheet`}><Icon name="back" size={18} /> 일촬표 목록</a>
        <div className="sheethead__row">
          <h1>{day.day_no}회차 일촬표</h1>
          <span className={`tag ${confirmed ? "tag--ok" : "tag--draft"}`}>{day.status}</span>
        </div>
        <div className="sheethead__actions">
          <div className="seg" role="tablist" aria-label="보기">
            <button role="tab" aria-selected={view === "edit"} onClick={() => setView("edit")}>입력하기</button>
            <button role="tab" aria-selected={view === "paper"} onClick={() => setView("paper")}>완성본 보기</button>
          </div>
          <button className="btn" onClick={() => copyText(dayNotice(project.name, day, d), "단톡방 공지를 복사했어요. 카톡방에 붙여 넣으세요.")}><Icon name="copy" size={18} /> 단톡방 공지 복사</button>
          <button className="btn" disabled={!day.date} onClick={() => saveIcs(`${project.name} ${day.day_no}회차`, project.name, [dayToCal(project.name, day, d)])}><Icon name="calendar" size={18} /> 내 캘린더에 넣기</button>
          <button className="btn" disabled={pdfBusy} onClick={() => pdf("portrait")}><Icon name="print" size={18} /> {pdfBusy ? "PDF 만드는 중" : "PDF 저장 (세로)"}</button>
          <button className="btn" disabled={pdfBusy} onClick={() => pdf("landscape")}><Icon name="print" size={18} /> PDF 저장 (가로)</button>
          <button className="btn btn--quiet" onClick={() => print(orient)}><Icon name="print" size={18} /> 인쇄</button>
          {confirmed
            ? <button className="btn btn--quiet" onClick={() => patchDay({ status: "초안" })}>다시 초안으로</button>
            : <button className="btn btn--primary" onClick={() => patchDay({ status: "확정" })}><Icon name="check" size={18} /> 확정하기</button>}
        </div>
        {!confirmed && <p className="draftnote">자동으로 채운 내용은 초안이에요. 확인하고 고친 뒤 확정하기를 눌러 주세요.</p>}
      </div>

      {view === "paper" ? (
        <>
          <div className="seg paperorient" role="group" aria-label="용지 방향">
            <button aria-pressed={orient === "portrait"} onClick={() => setOrient("portrait")}>세로</button>
            <button aria-pressed={orient === "landscape"} onClick={() => setOrient("landscape")}>가로</button>
          </div>
          <p className="muted papertip">칸을 눌러 바로 고칠 수 있어요. 배우 칸의 0은 눌러서 켜고 꺼요. 스태프는 입력하기 5번에서 골라요.</p>
          <div className="paperwrap">
            <CallSheetPaper project={project} dayNo={day.day_no} date={day.date} status={day.status} d={d} staff={staff} castKeys={castKeys} orient={orient} onEdit={patch} />
          </div>
        </>
      ) : (
        <div className="editor">
          <section className="card" aria-labelledby="s1">
            <h2 id="s1"><span className="step mono">1</span> 날짜와 집합</h2>
            <div className="grid-form">
              <Field label="회차"><input className="input mono" type="number" min={1} value={day.day_no} onChange={(e) => patchDay({ day_no: Number(e.target.value) || 1 })} /></Field>
              <Field label="날짜" hint="일출·일몰은 날짜를 바꾸면 자동으로 채워져요"><input className="input" type="date" value={day.date || ""} onChange={(e) => onDate(e.target.value)} /></Field>
              <Field label="스태프 콜타임"><input className="input mono" type="time" value={d.call_time || ""} onChange={(e) => patch({ call_time: e.target.value })} /></Field>
              <Field label="첫 촬영 시작"><input className="input mono" type="time" value={d.shoot_start || ""} onChange={(e) => patch({ shoot_start: e.target.value })} /></Field>
              <Field label="집합 장소" wide hint="로케이션에 있는 곳을 고르면 주소와 주차장이 같이 채워져요"><input className="input" value={d.assembly || ""} onChange={(e) => pickAssembly(e.target.value)} placeholder="집합 장소" list="loc-names" /></Field>
              <Field label="집합 주소" wide><input className="input" value={d.assembly_address || ""} onChange={(e) => patch({ assembly_address: e.target.value })} placeholder="주소" /></Field>
              <Field label="주차" wide>
                <div className="inline-input">
                  <input className="input" value={d.parking || ""} onChange={(e) => patch({ parking: e.target.value })} placeholder="주차장 이름" />
                  <button type="button" className="btn btn--sm" onClick={fillParking} disabled={parkBusy || !(d.assembly || d.assembly_address)}><Icon name="car" size={16} /> {parkBusy ? "찾는 중" : "근처 주차장 넣기"}</button>
                </div>
              </Field>
              <Field label="일출"><input className="input mono" value={d.sunrise || ""} onChange={(e) => patch({ sunrise: e.target.value })} placeholder="05:31" /></Field>
              <Field label="일몰"><input className="input mono" value={d.sunset || ""} onChange={(e) => patch({ sunset: e.target.value })} placeholder="19:31" /></Field>
              <Field label="날씨"><input className="input" value={d.weather || ""} onChange={(e) => patch({ weather: e.target.value })} placeholder="맑음, 40도" /></Field>
              <Field label="강수 확률"><input className="input" value={d.rain || ""} onChange={(e) => patch({ rain: e.target.value })} placeholder="2%" /></Field>
              <Field label="조식"><input className="input" value={d.meals?.b || ""} onChange={(e) => patch({ meals: { ...d.meals, b: e.target.value } })} placeholder="현장제공" /></Field>
              <Field label="중식"><input className="input" value={d.meals?.l || ""} onChange={(e) => patch({ meals: { ...d.meals, l: e.target.value } })} placeholder="식당 이름" /></Field>
              <Field label="석식"><input className="input" value={d.meals?.d || ""} onChange={(e) => patch({ meals: { ...d.meals, d: e.target.value } })} placeholder="개별진행" /></Field>
            </div>
            <datalist id="loc-names">{locs.rows.map((l) => <option key={l.id} value={l.name} />)}</datalist>
          </section>

          <section className="card" aria-labelledby="s2">
            <h2 id="s2"><span className="step mono">2</span> 오늘 찍을 씬</h2>
            <p className="muted">찍는 순서대로 눌러 주세요. 누르는 즉시 시간표가 다시 채워져요.</p>
            {scenes.status === "loading" ? <Skeleton rows={3} /> : scenes.rows.length === 0 ? (
              <Empty title="아직 씬이 없어요" body="컷 체크 탭에서 씬과 컷을 넣거나, 시나리오를 붙여 넣으면 AI가 나눠 줘요.">
                <a className="btn btn--primary" href={`${base}/directing/cuts`}>씬·컷 넣으러 가기</a>
              </Empty>
            ) : (
              <>
                <ul className="scenepick">
                  {scenes.rows.map((s) => {
                    const i = (d.scene_ids || []).indexOf(s.id);
                    return (
                      <li key={s.id}>
                        <button className="scenechip" aria-pressed={i >= 0} onClick={() => togglePick(s.id)}>
                          <span className="scenechip__no mono">{i >= 0 ? i + 1 : ""}</span>
                          <span className="strong">S#{s.scene_no}</span>
                          <span className="tag">{s.dn === "N" ? "밤" : "낮"}</span>
                          <span className="scenechip__sum">{s.summary || placeOf(s)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {picked.length > 1 && (
                  <ol className="order">
                    {picked.map((s, i) => (
                      <li key={s.id}>
                        <span className="mono">{i + 1}</span> S#{s.scene_no} <span className="muted">{placeOf(s)}</span>
                        <span className="order__btns">
                          <button className="iconbtn" aria-label="앞으로" disabled={i === 0} onClick={() => movePick(s.id, -1)}><Icon name="up" size={18} /></button>
                          <button className="iconbtn" aria-label="뒤로" disabled={i === picked.length - 1} onClick={() => movePick(s.id, 1)}><Icon name="down" size={18} /></button>
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </section>

          <section className="card card--flush" aria-labelledby="s3">
            <div className="card__pad">
              <h2 id="s3"><span className="step mono">3</span> 시간표</h2>
              <p className="muted">컷 하나에 <input aria-label="컷당 분" className="input input--inline mono" type="number" min={5} value={rules.perCut} onChange={(e) => patch({ rules: { ...rules, perCut: Number(e.target.value) || 20 } })} />분, 장소 이동 <input aria-label="이동 분" className="input input--inline mono" type="number" min={0} value={rules.move} onChange={(e) => patch({ rules: { ...rules, move: Number(e.target.value) || 0 } })} />분, 세팅 <input aria-label="세팅 분" className="input input--inline mono" type="number" min={0} value={rules.setup} onChange={(e) => patch({ rules: { ...rules, setup: Number(e.target.value) || 0 } })} />분으로 계산해요.</p>
              <div className="btnrow">
                <button className="btn" onClick={() => fillAll()}>시간표 다시 채우기</button>
                <button className="btn" onClick={aiPolish} disabled={!!aiBusy}><Icon name="wand" size={18} /> {aiBusy === "timetable" ? "AI가 다듬는 중" : "AI로 다듬기"}</button>
              </div>
            </div>
            {(d.rows || []).length === 0 ? (
              <div className="card__pad"><p className="muted">씬을 고르면 여기에 시간표가 생겨요.</p></div>
            ) : (
              <div className="tt" role="table" aria-label="시간표">
                {(d.rows || []).map((r, i) => (
                  <div key={r.id} className={`tt__row tt__row--${r.type}`} role="row">
                    <div className="tt__time">
                      <input className="input input--time mono" aria-label="시작" value={r.start} onChange={(e) => setRow(r.id, { start: e.target.value })} />
                      <span className="muted">-</span>
                      <input className="input input--time mono" aria-label="끝" value={r.end} onChange={(e) => setRow(r.id, { end: e.target.value })} />
                    </div>
                    {r.type === "scene" ? (
                      <div className="tt__body">
                        <div className="tt__meta"><span className="strong">S#{r.scene_no}</span><span className="tag">{r.dn === "N" ? "밤" : "낮"}</span><span className="muted">{r.place}</span>{r.cuts ? <span className="muted mono">{r.cuts}컷</span> : null}</div>
                        <input className="input" aria-label="내용" value={r.text} onChange={(e) => setRow(r.id, { text: e.target.value })} />
                        <div className="tt__extra">
                          <input className="input" aria-label="노트" placeholder="노트 (예: 이동하면서 촬영)" value={r.note || ""} onChange={(e) => setRow(r.id, { note: e.target.value })} />
                          <input className="input mono" aria-label="컷 순서" placeholder="컷 순서 3>1>2" value={r.order || ""} onChange={(e) => setRow(r.id, { order: e.target.value })} />
                        </div>
                      </div>
                    ) : (
                      <div className="tt__body"><input className="input strong" aria-label="내용" value={r.text} onChange={(e) => setRow(r.id, { text: e.target.value })} placeholder="예: 이동 및 세팅, 리허설" /></div>
                    )}
                    <div className="tt__tools">
                      <button className="iconbtn" aria-label="위로" disabled={i === 0} onClick={() => moveRow(r.id, -1)}><Icon name="up" size={18} /></button>
                      <button className="iconbtn" aria-label="아래로" disabled={i === (d.rows || []).length - 1} onClick={() => moveRow(r.id, 1)}><Icon name="down" size={18} /></button>
                      <button className="iconbtn iconbtn--danger" aria-label="이 줄 지우기" onClick={() => delRow(r.id)}><Icon name="trash" size={18} /></button>
                    </div>
                  </div>
                ))}
              </div>
            )}
            <div className="card__pad"><button className="btn btn--quiet" onClick={addRow}><Icon name="plus" size={18} /> 줄 추가 (이동, 리허설, 식사)</button></div>
          </section>

          <section className="card" aria-labelledby="s4">
            <h2 id="s4"><span className="step mono">4</span> 배우 콜타임</h2>
            <p className="muted">씬에 배우가 들어 있으면 첫 씬 1시간 전 콜로 자동으로 채워요. 연락처의 배우를 눌러 이 회차에 넣거나 뺄 수도 있어요.</p>
            {actors.length > 0 ? (
              <ul className="checks" aria-label="이 회차에 나오는 배우">
                {actors.map((p) => (
                  <li key={p.id}>
                    <label className="check">
                      <input type="checkbox" checked={inCast(p)} onChange={() => toggleActor(p)} />
                      <span>{p.name}{p.character ? ` (${p.character})` : ""}</span>
                    </label>
                  </li>
                ))}
              </ul>
            ) : <p className="muted">연락처에 배우를 넣으면 여기서 골라 넣을 수 있어요. <a href={`${base}/directing/contacts`}>연락처 넣기</a></p>}
            {(d.cast || []).length > 0 && (
              <>
                <CastTimeline cast={d.cast || []} rows={d.rows || []} />
                <div className="btnrow">
                  {(d.cast || []).map((c) => (
                    <button key={c.name} className="btn btn--sm btn--quiet" onClick={() => copyText(callMessage(project.name, shortDate(day.date), day.day_no, c, d.rows || [], d.assembly), `${c.name} 배우님 안내 문자를 복사했어요`)}>
                      <Icon name="copy" size={16} /> {c.character || c.name} 안내 문자
                    </button>
                  ))}
                </div>
              </>
            )}
            {(d.cast || []).length === 0 ? null : (
              <div className="tablewrap">
                <table className="table">
                  <thead><tr><th>배우</th><th>배역</th><th>콜타임</th><th>의상</th><th>분장</th><th>완료</th><th>기타</th></tr></thead>
                  <tbody>
                    {(d.cast || []).map((c, i) => (
                      <tr key={i}>
                        <td><input className="input" aria-label="배우" value={c.name} onChange={(e) => setCast(i, { name: e.target.value })} /></td>
                        <td><input className="input" aria-label="배역" value={c.character || ""} onChange={(e) => setCast(i, { character: e.target.value })} /></td>
                        {(["call", "costume", "makeup", "done"] as const).map((k) => <td key={k}><input className="input input--time mono" aria-label={k} value={(c as any)[k]} onChange={(e) => setCast(i, { [k]: e.target.value })} /></td>)}
                        <td><input className="input" aria-label="기타" value={c.etc || ""} onChange={(e) => setCast(i, { etc: e.target.value })} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="card" aria-labelledby="s5">
            <h2 id="s5"><span className="step mono">5</span> 스태프 명단</h2>
            {crew.length === 0 ? (
              <p className="muted">연락처 탭에 스태프를 넣으면 이름과 번호가 자동으로 들어가요. <a href={`${base}/directing/contacts`}>연락처 넣기</a></p>
            ) : (
              <ul className="checks">
                {crew.map((p) => {
                  const on = staff.some((s) => s.id === p.id);
                  return (
                    <li key={p.id}>
                      <label className="check">
                        <input type="checkbox" checked={on} onChange={() => patch({ staff_ids: on ? staff.filter((s) => s.id !== p.id).map((s) => s.id) : [...staff.map((s) => s.id), p.id] })} />
                        <span>{p.role || p.dept} {p.name}</span>
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
            {crew.length > 0 && <label className="check"><input type="checkbox" checked={!!d.staff_plain} onChange={() => patch({ staff_plain: !d.staff_plain })} /><span>직함 빼고 이름과 번호만 보이기</span></label>}
          </section>

          <section className="card" aria-labelledby="s6">
            <h2 id="s6"><span className="step mono">6</span> 준비사항과 공지</h2>
            <div className="grid-form">
              <Field label="미술·소품·의상" wide hint="씬마다 적어 둔 소품이 자동으로 들어가요">
                <textarea className="input textarea" rows={5} value={d.prep || ""} onChange={(e) => patch({ prep: e.target.value })} placeholder={"#씬번호 준비물, 준비물"} />
              </Field>
              <label className="check field--wide"><input type="checkbox" checked={!!d.prep_private} onChange={() => patch({ prep_private: !d.prep_private })} /><span>소품 목록은 연출·제작팀만 보기 (인쇄·단톡방 공지·개인 링크에서 빠져요)</span></label>
              <Field label="팀원에게 보일 소품" wide hint="개인용 링크에서 배우·촬영팀·동시녹음은 물건 이름만 봐요. 비워 두면 위 메모에서 이름만 뽑아요">
                <input className="input" value={d.props_list || ""} onChange={(e) => patch({ props_list: e.target.value })} placeholder={d.prep_private ? "비워 두면 아무것도 안 보여요" : propNames(d.prep) || "소품 이름, 소품 이름"} />
              </Field>
              <div className="field--wide"><button className="btn btn--quiet" onClick={aiPrep} disabled={!!aiBusy}><Icon name="wand" size={18} /> {aiBusy === "prep" ? "AI가 정리하는 중" : "AI로 준비물 정리"}</button></div>
              <Field label="기타" wide><textarea className="input textarea" rows={2} value={d.etc || ""} onChange={(e) => patch({ etc: e.target.value })} placeholder="#15, 12-3 연무기" /></Field>
              <Field label="장소 안내" wide><textarea className="input textarea" rows={3} value={d.place_info || ""} onChange={(e) => patch({ place_info: e.target.value })} placeholder={"의상분장실 : 대대초소\n데이터매니저 : 대대초소"} /></Field>
              <Field label="공지 한 줄" wide><input className="input" value={d.notice || ""} onChange={(e) => patch({ notice: e.target.value })} placeholder="날씨가 매우 덥습니다. 수분섭취와 그늘을 애용하세요." /></Field>
            </div>
          </section>

          <section className="card" aria-labelledby="s7">
            <h2 id="s7">의견 남기기</h2>
            <Comments target={`shoot_day:${day.id}`} />
          </section>

          <div className="danger-zone">
            <Confirm label="이 일촬표 지우기" onYes={removeDay}>이 일촬표 지우기</Confirm>
            <span className="muted">지우면 되돌릴 수 없어요.</span>
          </div>
        </div>
      )}
      <div className="print-area" aria-hidden="true" ref={printRef}>
        <CallSheetPaper project={project} dayNo={day.day_no} date={day.date} status={day.status} d={d} staff={staff} castKeys={castKeys} orient={orient} />
      </div>
    </main>
  );
}
