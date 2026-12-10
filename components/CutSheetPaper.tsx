import type { Cut, Scene } from "@/lib/types";

type Props = { project: string; title: string; scenes: Scene[]; cuts: Cut[]; orient: "portrait" | "landscape" };

/** A pen-and-paper cut checklist: big rows, empty take boxes, three result circles, room for a note. */
export function CutSheetPaper({ project, title, scenes, cuts, orient }: Props) {
  const land = orient === "landscape";
  const takes = land ? 10 : 6;
  const total = cuts.filter((c) => scenes.some((s) => s.id === c.scene_id)).length;
  return (
    <article className={`cutpaper${land ? " cutpaper--land" : ""}`} aria-label="컷 체크표 인쇄본">
      <header className="cutpaper__head">
        <div><span className="strong">{project}</span> 컷 체크표</div>
        <div>{title}</div>
        <div>총 <span className="mono">{total}</span>컷</div>
        <div>스크립터 ____________</div>
      </header>
      <table className="cs">
        <colgroup>
          <col style={{ width: land ? "4%" : "6%" }} /><col style={{ width: land ? "24%" : "30%" }} /><col style={{ width: land ? "6%" : "7%" }} />
          {Array.from({ length: takes }).map((_, i) => <col key={i} />)}
          <col style={{ width: land ? "11%" : "15%" }} /><col style={{ width: land ? "17%" : "14%" }} />
        </colgroup>
        <thead>
          <tr><th>C#</th><th>내용</th><th>샷</th>{Array.from({ length: takes }).map((_, i) => <th key={i} className="mono">T{i + 1}</th>)}<th>결과</th><th>메모</th></tr>
        </thead>
        {scenes.map((s) => {
          const list = cuts.filter((c) => c.scene_id === s.id);
          return (
            <tbody key={s.id} className="cs__scene">
              <tr className="cs__band">
                <td colSpan={5 + takes}>
                  <span className="strong">S#{s.scene_no}</span> {s.dn === "N" ? "밤" : "낮"}/{s.ie === "E" ? "실외" : "실내"} {s.place ? `, ${s.place}` : ""}
                  <span className="cs__sum">{s.summary}{s.cast_names?.length ? ` (${s.cast_names.join(", ")})` : ""}</span>
                </td>
              </tr>
              {(list.length ? list : [null, null, null]).map((c, i) => (
                <tr key={c?.id || `blank${i}`} className="cs__cut">
                  <td className="center strong mono">{c?.cut_no || ""}</td>
                  <td>{c?.description || ""}</td>
                  <td className="center small">{c?.shot || ""}</td>
                  {Array.from({ length: takes }).map((_, t) => <td key={t} className={`cs__take${c && t < c.takes ? " is-done" : ""}`}>{c && t < c.takes ? "/" : ""}</td>)}
                  <td className="cs__res">
                    {["OK", "KP", "NG"].map((r) => <span key={r} className={`cs__circle${c && ((r === "KP" ? "KEEP" : r) === c.status) ? " is-on" : ""}`}>{r}</span>)}
                  </td>
                  <td className="small">{c?.note || ""}</td>
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
      <footer className="cutpaper__foot">T칸에는 테이크마다 빗금, OK 테이크에 동그라미. 결과는 OK, KP(KEEP), NG 중 하나에 동그라미.</footer>
    </article>
  );
}
