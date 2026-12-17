import type { CastCall, DayData, Person, Project, Row } from "@/lib/types";
import { koDate } from "@/lib/schedule";
import { CastTimeline } from "./CastTimeline";

type Props = { project: Project; dayNo: number; date: string | null; status: string; d: DayData; staff: Person[]; castKeys: { key: string; label: string }[]; orient?: "portrait" | "landscape";
  /** When given, every cell on the sheet can be edited in place; each change is passed here. */
  onEdit?: (p: Partial<DayData>) => void };

/**
 * One editable cell. Plain text when the sheet is read-only. Commits on blur (Enter for one-line cells,
 * Esc cancels); remounts when the saved value changes so the typed DOM never fights React.
 */
function E({ v, on, multi, label }: { v?: string | number | null; on?: (s: string) => void; multi?: boolean; label: string }) {
  const val = v == null ? "" : String(v);
  if (!on) return <>{val}</>;
  return (
    <span key={val} className={`ed${multi ? " ed--multi" : ""}`} contentEditable suppressContentEditableWarning role="textbox" aria-label={label} aria-multiline={multi || undefined} tabIndex={0}
      onKeyDown={(e) => {
        const el = e.currentTarget;
        if (e.key === "Enter" && !multi && !e.nativeEvent.isComposing) { e.preventDefault(); el.blur(); }
        if (e.key === "Escape") { el.textContent = val; el.blur(); }
      }}
      onPaste={(e) => { e.preventDefault(); document.execCommand("insertText", false, e.clipboardData.getData("text/plain")); }}
      onBlur={(e) => { const t = (multi ? e.currentTarget.innerText : e.currentTarget.textContent || "").replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").trim(); if (t !== val.trim()) on(t); }}>
      {val}
    </span>
  );
}

/** The printed sheet. Same grid every time: header, time table, cast and staff, prep, place and notice. */
export function CallSheetPaper({ project, dayNo, date, status, d, staff, castKeys, orient = "portrait", onEdit }: Props) {
  const land = orient === "landscape";
  const rows = d.rows || [];
  const firstScene = rows.find((r) => r.type === "scene");
  const wrapRow = [...rows].reverse().find((r) => r.text === "촬영종료");
  const wrap = wrapRow?.start || d.wrap || "";
  // edit helpers: undefined when read-only, so <E> renders plain text
  const ed = onEdit;
  const f = (k: keyof DayData) => ed && ((s: string) => ed({ [k]: s } as Partial<DayData>));
  const meal = (k: "b" | "l" | "d") => ed && ((s: string) => ed({ meals: { ...d.meals, [k]: s } }));
  const row = (id: string, p: Partial<Row>) => ed?.({ rows: rows.map((r) => (r.id === id ? { ...r, ...p } : r)) });
  const rf = (r: Row, k: keyof Row) => ed && ((s: string) => row(r.id, { [k]: k === "cuts" ? (s === "" || isNaN(Number(s)) ? undefined : Number(s)) : s } as Partial<Row>));
  const time = (r: Row) => ed && ((s: string) => { const [a = "", b = ""] = s.split(/\s*[-~–]\s*/); row(r.id, { start: a, end: b }); });
  const cast = (i: number, k: keyof CastCall) => ed && ((s: string) => ed({ cast: (d.cast || []).map((c, j) => (j === i ? { ...c, [k]: s } : c)) }));
  const toggleCast = (r: Row, key: string) => { if (!ed) return; const on = (r.cast || []).includes(key); row(r.id, { cast: on ? (r.cast || []).filter((c) => c !== key) : [...(r.cast || []), key] }); };
  const castRows = d.cast || [];
  // Columns nobody filled in are left off, so 내용 and NOTE get the room and words stay whole
  const scenes = rows.filter((r) => r.type === "scene");
  const used = (k: keyof Row) => scenes.some((r) => r[k] !== undefined && r[k] !== null && String(r[k]).trim() !== "");
  const showNo = used("scene_no"), showSetup = used("setup"), showCuts = used("cuts"), showOrder = used("order");
  const ttCols = 5 + castKeys.length + [showNo, showSetup, showCuts, showOrder].filter(Boolean).length;
  const pad = (n: number, min: number) => Math.max(0, min - n);
  const half = Math.ceil(staff.length / 2);
  const staffPairs = land ? staff.map((p) => [p, undefined]) : Array.from({ length: Math.max(half, 1) }).map((_, i) => [staff[i], staff[i + half]]);

  const Head = (<>
      <table className="ps ps--head">
        <colgroup><col style={{ width: "58%" }} /><col style={{ width: "8%" }} /><col style={{ width: "22%" }} /><col style={{ width: "6%" }} /><col style={{ width: "6%" }} /></colgroup>
        <tbody>
          <tr className="band">
            <th className="ps__title">&lt;{project.name}&gt; 일일촬영계획표</th>
            <th>날짜</th><td className="strong">{koDate(date)}</td><th>회차</th><td className="strong center">{dayNo}</td>
          </tr>
        </tbody>
      </table>

      <table className="ps">
        <colgroup><col style={{ width: "9%" }} /><col style={{ width: "13%" }} /><col style={{ width: "9%" }} /><col style={{ width: "10%" }} /><col style={{ width: "4%" }} /><col style={{ width: "21%" }} /><col style={{ width: "18%" }} /><col style={{ width: "16%" }} /></colgroup>
        <tbody>
          <tr>
            <th className="sub">일출/일몰</th><td className="center mono">{ed ? <><E v={d.sunrise} on={f("sunrise")} label="일출" /><E v={d.sunset} on={f("sunset")} label="일몰" /></> : <>{d.sunrise || "--:--"}/{d.sunset || "--:--"}</>}</td>
            <th className="sub">날씨/강수량</th><td className="center">{ed ? <><E v={d.weather} on={f("weather")} label="날씨" /><E v={d.rain} on={f("rain")} label="강수량" /></> : <>{d.weather || ""}{d.rain ? `/${d.rain}` : ""}</>}</td>
            <td colSpan={2} className="center strong big">STAFF 콜타임 <span className="mono"><E v={d.call_time} on={f("call_time")} label="스태프 콜타임" /></span></td>
            <td colSpan={2} className="center strong">첫 촬영 <span className="mono"><E v={firstScene?.start || d.shoot_start} on={firstScene ? ed && ((s: string) => row(firstScene.id, { start: s })) : f("shoot_start")} label="첫 촬영" /></span></td>
          </tr>
          <tr>
            <th className="sub" rowSpan={3}>집합장소</th>
            <td colSpan={3} rowSpan={3} className="center">{ed ? <>
              <E v={d.assembly} on={f("assembly")} label="집합장소" />
              <span className="small"><E v={d.assembly_address} on={f("assembly_address")} label="집합 주소" /></span>
              <span className="small"><E v={d.parking} on={f("parking")} label="주차" /></span>
            </> : <>{d.assembly || ""}{d.assembly_address ? <><br /><span className="small">({d.assembly_address})</span></> : null}{d.parking ? <><br /><span className="small">주차: {d.parking}</span></> : null}</>}</td>
            <th className="sub">조</th><td className="center"><E v={d.meals?.b} on={meal("b")} label="아침" /></td>
            <td colSpan={2} rowSpan={3} className="center strong">촬영 종료 시간 <span className="mono big"><E v={wrap} on={wrapRow ? ed && ((s: string) => row(wrapRow.id, { start: s })) : f("wrap")} label="촬영 종료 시간" /></span></td>
          </tr>
          <tr><th className="sub">중</th><td className="center"><E v={d.meals?.l} on={meal("l")} label="점심" /></td></tr>
          <tr><th className="sub">석</th><td className="center"><E v={d.meals?.d} on={meal("d")} label="저녁" /></td></tr>
        </tbody>
      </table>

</>);
  const TT = (<>
      <table className="ps ps--tt">
        <colgroup>
          <col style={{ width: "11%" }} />{showNo && <col style={{ width: "5%" }} />}<col style={{ width: "3.2%" }} /><col style={{ width: "14%" }} /><col />
          {showSetup && <col style={{ width: "5%" }} />}{showCuts && <col style={{ width: "4%" }} />}
          {castKeys.map((c) => <col key={c.key} style={{ width: "3%" }} />)}
          <col style={{ width: "17%" }} />{showOrder && <col style={{ width: "9%" }} />}
        </colgroup>
        <thead>
          <tr className="band"><th colSpan={ttCols}>TIME TABLE</th></tr>
          <tr>
            <th rowSpan={2}>시간</th>{showNo && <th rowSpan={2}>#S</th>}<th rowSpan={2}>D<br />N</th>
            <th rowSpan={2}>장소</th><th rowSpan={2}>내용</th>{showSetup && <th rowSpan={2}>Set up</th>}{showCuts && <th rowSpan={2}>Cut</th>}
            {castKeys.length > 0 && <th colSpan={castKeys.length}>Cast</th>}
            <th rowSpan={2}>NOTE</th>{showOrder && <th rowSpan={2}>컷순서</th>}
          </tr>
          <tr>{castKeys.map((c) => <th key={c.key} className="castcol">{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => r.type === "scene" ? (
            <tr key={r.id} className="r-scene">
              <td className="center mono"><E v={`${r.start}${r.end ? `-${r.end}` : ""}`} on={time(r)} label="시간" /></td>
              {showNo && <td className="center strong"><E v={r.scene_no} on={rf(r, "scene_no")} label="씬 번호" /></td>}<td className="center"><E v={r.dn} on={rf(r, "dn")} label="D/N" /></td>
              <td className="center"><E v={r.place} on={rf(r, "place")} label="장소" /></td><td className="strong"><E v={r.text} on={rf(r, "text")} label="내용" /></td>
              {showSetup && <td className="center"><E v={r.setup} on={rf(r, "setup")} label="세팅" /></td>}{showCuts && <td className="center"><E v={r.cuts} on={rf(r, "cuts")} label="컷 수" /></td>}
              {castKeys.map((c) => <td key={c.key} className={`center castcol${ed ? " ed-toggle" : ""}`} onClick={ed ? () => toggleCast(r, c.key) : undefined} aria-label={ed ? `${c.label} 출연 켜고 끄기` : undefined} role={ed ? "checkbox" : undefined} aria-checked={ed ? (r.cast || []).includes(c.key) : undefined} tabIndex={ed ? 0 : undefined} onKeyDown={ed ? (e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); toggleCast(r, c.key); } } : undefined}>{(r.cast || []).includes(c.key) ? "0" : ""}</td>)}
              <td className="small"><E v={r.note} on={rf(r, "note")} label="노트" /></td>{showOrder && <td className="center small"><E v={r.order} on={rf(r, "order")} label="컷 순서" /></td>}
            </tr>
          ) : (
            <tr key={r.id} className="r-note">
              <td className="center mono strong"><E v={`${r.start}${r.end ? `-${r.end}` : ""}`} on={time(r)} label="시간" /></td>
              <td colSpan={ttCols - 1} className="strong"><E v={r.text} on={rf(r, "text")} label="내용" /></td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={ttCols} className="center small">시간표가 비어 있어요</td></tr>}
        </tbody>
      </table>

</>);
  const Cast = (<>
      <div className={land ? "ps-stack" : "ps-split"}>
        <table className="ps ps--cast">
          <colgroup><col style={{ width: "15%" }} /><col style={{ width: "12%" }} /><col style={{ width: "11%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col style={{ width: "9%" }} /><col /></colgroup>
          <thead>
            <tr className="band"><th colSpan={7}>배우</th></tr>
            <tr><th>배우</th><th>배역</th><th>콜타임</th><th>의상</th><th>분장</th><th>완료</th><th>기타</th></tr>
          </thead>
          <tbody>
            {castRows.map((c, i) => (
              <tr key={i}><td className="center"><E v={c.name} on={cast(i, "name")} label="배우" /></td><td className="center"><E v={c.character} on={cast(i, "character")} label="배역" /></td><td className="center mono"><E v={c.call} on={cast(i, "call")} label={`${c.name} 콜타임`} /></td><td className="center mono"><E v={c.costume} on={cast(i, "costume")} label="의상" /></td><td className="center mono"><E v={c.makeup} on={cast(i, "makeup")} label="분장" /></td><td className="center mono"><E v={c.done} on={cast(i, "done")} label="완료" /></td><td className="small"><E v={c.etc} on={cast(i, "etc")} label="기타" /></td></tr>
            ))}
            {Array.from({ length: pad(castRows.length, land ? 2 : 6) }).map((_, i) => <tr key={`e${i}`}><td>&nbsp;</td><td /><td /><td /><td /><td /><td /></tr>)}
          </tbody>
        </table>
        <table className="ps ps--staff">
          <thead><tr className="band"><th colSpan={land ? 2 : 4}>스태프</th></tr></thead>
          <tbody>
            {staffPairs.map(([a, b], i) => (
              <tr key={i}>
                <th className="right">{a ? (d.staff_plain ? a.name : `${a.role || a.dept} - ${a.name}`) : ""}</th><td className="mono">{a?.phone || ""}</td>
                {!land && <><th className="right">{b ? (d.staff_plain ? b.name : `${b.role || b.dept} - ${b.name}`) : ""}</th><td className="mono">{b?.phone || ""}</td></>}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

</>);
  const Prep = (<>
      <table className="ps ps--prep">
        <colgroup><col style={{ width: land ? "11%" : "5%" }} /><col style={{ width: land ? "39%" : "45%" }} /><col style={{ width: land ? "11%" : "5%" }} /><col /></colgroup>
        <thead><tr className="band"><th colSpan={4}>프로덕션 팀 준비사항</th></tr></thead>
        <tbody>
          <tr className="tall">
            <th className="sub vert">미술<br />소품<br />의상</th><td className="pre">{d.prep_private ? <E v={d.props_list} on={f("props_list")} multi label="팀원에게 보일 소품" /> : <E v={d.prep} on={f("prep")} multi label="미술·소품·의상" />}</td>
            <th className="sub vert">기<br />타</th><td className="pre"><E v={d.etc} on={f("etc")} multi label="기타" /></td>
          </tr>
          <tr className="tall">
            <th className="sub vert">장소<br />안내</th><td className="pre"><E v={d.place_info} on={f("place_info")} multi label="장소 안내" /></td>
            <td colSpan={2} className="center strong shade pre"><E v={d.notice} on={f("notice")} multi label="공지" /></td>
          </tr>
        </tbody>
      </table>
</>);

  return (
    <article className={`paper${land ? " paper--land" : ""}${ed ? " paper--edit" : ""}`} aria-label="일일촬영계획표 인쇄본">
      {status !== "확정" && <div className="paper__draft">초안: 확정 전이에요</div>}
      {Head}
      {land ? (
        <div className="land">
          <div className="land__main">{TT}</div>
          <div className="land__side">
            <div className="ps-ctl"><div className="ps-ctl__head">배우별 콜타임</div><CastTimeline cast={castRows} rows={rows} compact /></div>
            {Cast}
            {Prep}
          </div>
        </div>
      ) : (<>{TT}{Cast}{Prep}</>)}
    </article>
  );
}
