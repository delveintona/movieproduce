import type { CastCall, Row } from "@/lib/types";
import { toMin, toTime } from "@/lib/schedule";

/** Every actor on one line: when they are called, when they are on camera, when they are done. */
export function CastTimeline({ cast, rows, compact }: { cast: CastCall[]; rows: Row[]; compact?: boolean }) {
  if (!cast.length) return null;
  const scenes = rows.filter((r) => r.type === "scene");
  const lines = cast.map((c) => {
    const mine = scenes.filter((r) => (r.cast || []).some((n) => n === c.name || n === c.character));
    return { c, mine, call: toMin(c.call), done: toMin(c.done) };
  }).sort((a, b) => (a.call || 0) - (b.call || 0));

  const all = [...lines.map((l) => l.call), ...lines.map((l) => l.done), ...scenes.map((r) => toMin(r.start)), ...scenes.map((r) => toMin(r.end || r.start))].filter((x) => !isNaN(x));
  if (!all.length) return null;
  const from = Math.floor(Math.min(...all) / 60) * 60, to = Math.ceil(Math.max(...all) / 60) * 60;
  const span = Math.max(to - from, 60);
  const pct = (m: number) => `${((m - from) / span) * 100}%`;
  const hours = Array.from({ length: span / 60 + 1 }, (_, i) => from + i * 60);

  return (
    <div className={`ctl${compact ? " ctl--compact" : ""}`} role="table" aria-label="배우별 콜타임">
      <div className="ctl__row ctl__axis" role="row" aria-hidden="true">
        <span />
        <div className="ctl__track">{hours.map((h) => <span key={h} className="ctl__hour mono" style={{ left: pct(h) }}>{toTime(h).slice(0, 2)}</span>)}</div>
      </div>
      {lines.map(({ c, mine, call, done }) => (
        <div key={c.name} className="ctl__row" role="row">
          <div className="ctl__who" role="cell">
            <span className="ctl__call mono">{c.call || "--:--"}</span>
            <span className="ctl__name"><span className="strong">{c.character || c.name}</span>{c.character && c.character !== c.name ? <span className="muted"> {c.name}</span> : null}</span>
          </div>
          <div className="ctl__track" role="cell" aria-label={`콜 ${c.call}, 촬영 ${mine.map((r) => `S#${r.scene_no} ${r.start}`).join(", ") || "없음"}, 완료 ${c.done}`}>
            {hours.map((h) => <span key={h} className="ctl__grid" style={{ left: pct(h) }} />)}
            {!isNaN(call) && !isNaN(done) && <span className="ctl__stay" style={{ left: pct(call), width: `calc(${pct(done)} - ${pct(call)})` }} />}
            {mine.map((r) => {
              const a = toMin(r.start), b = toMin(r.end || r.start) || a + 30;
              return <span key={r.id} className="ctl__scene" style={{ left: pct(a), width: `calc(${pct(b)} - ${pct(a)})` }}>{compact ? "" : r.scene_no}</span>;
            })}
            {!isNaN(call) && <span className="ctl__pin" style={{ left: pct(call) }} />}
          </div>
        </div>
      ))}
    </div>
  );
}

/** One message per actor, ready to paste into a DM. */
export function callMessage(project: string, dateLabel: string, dayNo: number, c: CastCall, rows: Row[], place?: string) {
  const mine = rows.filter((r) => r.type === "scene" && (r.cast || []).some((n) => n === c.name || n === c.character));
  return [
    `[${project}] ${dateLabel} ${dayNo}회차`,
    `${c.name} 배우님${c.character ? ` (${c.character} 역)` : ""} 콜타임 안내드려요.`,
    `콜 ${c.call}  의상 ${c.costume}  분장 ${c.makeup}`,
    mine.length ? `촬영 ${mine.map((r) => `S#${r.scene_no} ${r.start}`).join(", ")}` : "",
    `예상 완료 ${c.done}`,
    place ? `집합 ${place}` : "",
  ].filter(Boolean).join("\n");
}
