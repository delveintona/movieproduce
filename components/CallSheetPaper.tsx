import type { DayData, Person, Project } from "@/lib/types";
import { koDate } from "@/lib/schedule";
import { CastTimeline } from "./CastTimeline";

type Props = { project: Project; dayNo: number; date: string | null; status: string; d: DayData; staff: Person[]; castKeys: { key: string; label: string }[]; orient?: "portrait" | "landscape" };

/** The printed sheet. Same grid every time: header, time table, cast and staff, prep, place and notice. */
export function CallSheetPaper({ project, dayNo, date, status, d, staff, castKeys, orient = "portrait" }: Props) {
  const land = orient === "landscape";
  const rows = d.rows || [];
  const firstScene = rows.find((r) => r.type === "scene");
  const wrap = [...rows].reverse().find((r) => r.text === "촬영종료")?.start || d.wrap || "";
  const castRows = d.cast || [];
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
            <th className="sub">일출/일몰</th><td className="center mono">{d.sunrise || "--:--"}/{d.sunset || "--:--"}</td>
            <th className="sub">날씨/강수량</th><td className="center">{d.weather || ""}{d.rain ? `/${d.rain}` : ""}</td>
            <td colSpan={2} className="center strong big">STAFF 콜타임 <span className="mono">{d.call_time || ""}</span></td>
            <td colSpan={2} className="center strong">첫 촬영 <span className="mono">{firstScene?.start || d.shoot_start || ""}</span></td>
          </tr>
          <tr>
            <th className="sub" rowSpan={3}>집합장소</th>
            <td colSpan={3} rowSpan={3} className="center">{d.assembly || ""}{d.assembly_address ? <><br /><span className="small">({d.assembly_address})</span></> : null}{d.parking ? <><br /><span className="small">주차: {d.parking}</span></> : null}</td>
            <th className="sub">조</th><td className="center">{d.meals?.b || ""}</td>
            <td colSpan={2} rowSpan={3} className="center strong">촬영 종료 시간 <span className="mono big">{wrap}</span></td>
          </tr>
          <tr><th className="sub">중</th><td className="center">{d.meals?.l || ""}</td></tr>
          <tr><th className="sub">석</th><td className="center">{d.meals?.d || ""}</td></tr>
        </tbody>
      </table>

</>);
  const TT = (<>
      <table className="ps ps--tt">
        <colgroup>
          <col style={{ width: "11.5%" }} /><col style={{ width: "5%" }} /><col style={{ width: "3%" }} /><col style={{ width: "10%" }} /><col />
          <col style={{ width: "4.5%" }} /><col style={{ width: "4%" }} />
          {castKeys.map((c) => <col key={c.key} style={{ width: "2.6%" }} />)}
          <col style={{ width: "15%" }} /><col style={{ width: "9%" }} />
        </colgroup>
        <thead>
          <tr className="band"><th colSpan={9 + castKeys.length}>TIME TABLE</th></tr>
          <tr>
            <th rowSpan={2}>시간</th><th rowSpan={2}>#S</th><th rowSpan={2}>D<br />N</th>
            <th rowSpan={2}>장소</th><th rowSpan={2}>내용</th><th rowSpan={2}>Set up</th><th rowSpan={2}>Cut</th>
            {castKeys.length > 0 && <th colSpan={castKeys.length}>Cast</th>}
            <th rowSpan={2}>NOTE</th><th rowSpan={2}>컷순서</th>
          </tr>
          <tr>{castKeys.map((c) => <th key={c.key} className="castcol">{c.label}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((r) => r.type === "scene" ? (
            <tr key={r.id} className="r-scene">
              <td className="center mono">{r.start}{r.end ? `-${r.end}` : ""}</td>
              <td className="center strong">{r.scene_no}</td><td className="center">{r.dn}</td>
              <td className="center small">{r.place}</td><td className="strong">{r.text}</td>
              <td className="center">{r.setup}</td><td className="center">{r.cuts ?? ""}</td>
              {castKeys.map((c) => <td key={c.key} className="center castcol">{(r.cast || []).includes(c.key) ? "0" : ""}</td>)}
              <td className="small">{r.note}</td><td className="center small">{r.order}</td>
            </tr>
          ) : (
            <tr key={r.id} className="r-note">
              <td className="center mono strong">{r.start}{r.end ? `-${r.end}` : ""}</td>
              <td colSpan={8 + castKeys.length} className="strong">{r.text}</td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={9 + castKeys.length} className="center small">시간표가 비어 있어요</td></tr>}
        </tbody>
      </table>

</>);
  const Cast = (<>
      <div className={land ? "ps-stack" : "ps-split"}>
        <table className="ps">
          <thead>
            <tr className="band"><th colSpan={7}>배우</th></tr>
            <tr><th>배우</th><th>배역</th><th>콜타임</th><th>의상</th><th>분장</th><th>완료</th><th>기타</th></tr>
          </thead>
          <tbody>
            {castRows.map((c, i) => (
              <tr key={i}><td className="center">{c.name}</td><td className="center">{c.character}</td><td className="center mono">{c.call}</td><td className="center mono">{c.costume}</td><td className="center mono">{c.makeup}</td><td className="center mono">{c.done}</td><td className="small">{c.etc}</td></tr>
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
            <tr><th colSpan={land ? 1 : 2} className="right">총 인원 수:</th><td colSpan={land ? 1 : 2} className="center">배우포함 총 {staff.length + castRows.length}명</td></tr>
          </tbody>
        </table>
      </div>

</>);
  const Prep = (<>
      <table className="ps">
        <thead><tr className="band"><th colSpan={4}>프로덕션 팀 준비사항</th></tr></thead>
        <tbody>
          <tr className="tall">
            <th className="sub vert">미술<br />소품<br />의상</th><td className="pre">{d.prep_private ? d.props_list : d.prep}</td>
            <th className="sub vert">기<br />타</th><td className="pre">{d.etc}</td>
          </tr>
          <tr className="tall">
            <th className="sub vert">장소<br />안내</th><td className="pre">{d.place_info}</td>
            <td colSpan={2} className="center strong shade pre">{d.notice}</td>
          </tr>
        </tbody>
      </table>
</>);

  return (
    <article className={`paper${land ? " paper--land" : ""}`} aria-label="일일촬영계획표 인쇄본">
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
