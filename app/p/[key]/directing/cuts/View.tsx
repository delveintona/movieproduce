"use client";
import { useEffect, useMemo, useState } from "react";
import { CutSheetPaper } from "@/components/CutSheetPaper";
import { printDoc, type Orient } from "@/lib/print";
import { isImage, signedUrls, type FileRow } from "@/lib/files";
import { askAI, useProject, useRows } from "@/lib/data";
import type { Cut, Location, Scene, ShootDay } from "@/lib/types";
import { Confirm, Drawer, Empty, ErrorBox, Field, SaveInput, Skeleton, toast } from "@/components/ui";
import { FileViewer } from "@/components/FileViewer";
import { readViewer, watermarkText } from "@/lib/viewer";
import { Icon } from "@/components/Icon";

const STATUS = ["OK", "KEEP", "NG"] as const;
const blankScene = { scene_no: "", place: "", dn: "D", ie: "I", summary: "", cast: "", props: "" };

export default function Cuts() {
  const { base, db, project, key } = useProject();
  const files = useRows<FileRow>("files");
  const [boards, setBoards] = useState<Record<string, string>>({});
  const [view, setView] = useState<FileRow | null>(null);
  const [orient, setOrient] = useState<Orient>("portrait");
  const scenes = useRows<Scene>("scenes", [{ col: "sort" }, { col: "created_at" }]);
  const cuts = useRows<Cut>("cuts", [{ col: "sort" }, { col: "cut_no" }]);
  const days = useRows<ShootDay>("shoot_days", [{ col: "day_no" }]);
  const locs = useRows<Location>("locations");
  const [filter, setFilter] = useState("all");
  const [adding, setAdding] = useState(false);
  const [pasting, setPasting] = useState(false);
  const [form, setForm] = useState(blankScene);
  const [editId, setEditId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const shown = useMemo(() => {
    if (filter === "all") return scenes.rows;
    const day = days.rows.find((d) => d.id === filter);
    const ids = day?.data?.scene_ids || [];
    return ids.map((id) => scenes.rows.find((s) => s.id === id)).filter(Boolean) as Scene[];
  }, [filter, scenes.rows, days.rows]);
  const shownCuts = cuts.rows.filter((c) => shown.some((s) => s.id === c.scene_id));
  const okCount = shownCuts.filter((c) => c.status === "OK").length;
  const boardFiles = files.rows.filter((f) => f.kind === "콘티" && f.scene_no && isImage(f));
  useEffect(() => {
    const need = boardFiles.map((f) => f.path).filter((p) => !boards[p]);
    if (need.length) signedUrls(db, need).then((u) => setBoards((x) => ({ ...x, ...u })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files.rows, db]);
  const dayTitle = filter === "all" ? "전체 씬" : (() => { const d = days.rows.find((x) => x.id === filter); return d ? `${d.day_no}회차 ${d.date || ""}` : ""; })();
  const print = (o: Orient) => { setOrient(o); printDoc(o); };

  const saveScene = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.scene_no.trim()) return toast("씬 번호를 적어 주세요.");
    const vals = { scene_no: form.scene_no.trim(), place: form.place.trim(), dn: form.dn, ie: form.ie, summary: form.summary.trim(), props: form.props.trim(), cast_names: form.cast.split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean) };
    try {
      if (editId) await scenes.update(editId, vals as any);
      else await scenes.insert({ ...vals, sort: scenes.rows.length } as any);
      setForm(blankScene); setAdding(false); setEditId(null);
    } catch { toast("저장하지 못했어요."); }
  };

  const startEdit = (s: Scene) => {
    setEditId(s.id); setAdding(true);
    setForm({ scene_no: s.scene_no, place: s.place || "", dn: s.dn, ie: s.ie, summary: s.summary || "", cast: (s.cast_names || []).join(", "), props: s.props || "" });
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const runAI = async () => {
    if (!text.trim()) return toast("시나리오나 콘티를 붙여 넣어 주세요.");
    setBusy(true);
    const { data, error } = await askAI<any[]>("cuts", { text });
    if (error || !Array.isArray(data)) { setBusy(false); return toast(error || "AI 답을 읽지 못했어요."); }
    try {
      let sort = scenes.rows.length;
      for (const s of data) {
        const [row] = await scenes.insert({ scene_no: String(s.scene_no), place: s.place || "", dn: /n|밤/i.test(s.dn) ? "N" : "D", ie: /e|외/i.test(s.ie) ? "E" : "I", summary: s.summary || "", props: s.props || "", cast_names: s.cast || [], sort: sort++ } as any);
        if (s.cuts?.length) await cuts.insert(s.cuts.map((c: any, i: number) => ({ scene_id: row.id, cut_no: String(c.cut_no), description: c.description || "", shot: c.shot || "", sort: i })) as any);
      }
      toast(`씬 ${data.length}개를 넣었어요. 확인하고 고쳐 주세요.`);
      setText(""); setPasting(false);
    } catch { toast("일부를 저장하지 못했어요. 다시 불러와 확인해 주세요."); cuts.reload(); }
    setBusy(false);
  };

  const addCut = async (s: Scene) => {
    const mine = cuts.rows.filter((c) => c.scene_id === s.id);
    const next = String(mine.reduce((m, c) => Math.max(m, parseInt(c.cut_no) || 0), 0) + 1);
    try { await cuts.insert({ scene_id: s.id, cut_no: next, description: "", sort: mine.length } as any); } catch { toast("컷을 넣지 못했어요."); }
  };

  const setStatus = (c: Cut, st: string) => cuts.update(c.id, { status: c.status === st ? "대기" : st, ok_take: st === "OK" && c.takes ? String(c.takes) : c.ok_take, updated_at: new Date().toISOString() } as any).catch(() => toast("저장하지 못했어요."));

  const loading = scenes.status === "loading" || cuts.status === "loading";

  return (
    <main className="page">
      <div className="page__head page__head--row" data-tour="head">
        <div>
          <h1>컷 체크</h1>
          <p className="muted">현장에서 OK, KEEP, NG를 누르고 테이크를 세요. 모두에게 바로 보여요.</p>
        </div>
        <div className="btnrow">
          <a className="btn btn--primary" href={`${base}/directing/cuts/log`}><Icon name="clapper" size={18} /> 빠른 테이크 기록</a>
          <button className="btn" onClick={() => { setPasting((v) => !v); setAdding(false); }}><Icon name="wand" size={18} /> 시나리오 붙여넣기</button>
          <button className="btn" onClick={() => { setAdding((v) => !v); setPasting(false); setEditId(null); setForm(blankScene); }}><Icon name="plus" size={18} /> 씬 추가</button>
        </div>
      </div>

      <Drawer open={pasting} title="시나리오, 콘티, 샷리스트 붙여넣기" onClose={() => setPasting(false)}>
        <p className="muted">글을 그대로 붙여 넣으면 AI가 씬과 컷으로 나눠 넣어요. 넣은 뒤에 얼마든지 고칠 수 있어요.</p>
        <textarea className="input textarea" rows={8} value={text} onChange={(e) => setText(e.target.value)} placeholder={"씬 번호 / 장소 / 낮·밤\n씬 내용\n1. 컷 내용\n2. 컷 내용"} />
        <div className="btnrow"><button className="btn btn--primary" onClick={runAI} disabled={busy}>{busy ? "AI가 나누는 중" : "씬·컷으로 나누기"}</button></div>
      </Drawer>

      <Drawer open={adding} title={editId ? "씬 고치기" : "씬 추가"} onClose={() => { setAdding(false); setEditId(null); }}>
        <form onSubmit={saveScene} className="grid-form">
          <Field label="씬 번호"><input className="input mono" value={form.scene_no} onChange={(e) => setForm({ ...form, scene_no: e.target.value })} placeholder="15" autoFocus /></Field>
          <Field label="장소"><input className="input" value={form.place} onChange={(e) => setForm({ ...form, place: e.target.value })} placeholder="장소" list="cut-locs" /></Field>
          <Field label="낮/밤">
            <div className="seg"><button type="button" aria-pressed={form.dn === "D"} onClick={() => setForm({ ...form, dn: "D" })}>낮</button><button type="button" aria-pressed={form.dn === "N"} onClick={() => setForm({ ...form, dn: "N" })}>밤</button></div>
          </Field>
          <Field label="실내/실외">
            <div className="seg"><button type="button" aria-pressed={form.ie === "I"} onClick={() => setForm({ ...form, ie: "I" })}>실내</button><button type="button" aria-pressed={form.ie === "E"} onClick={() => setForm({ ...form, ie: "E" })}>실외</button></div>
          </Field>
          <Field label="내용 한 줄" wide><input className="input" value={form.summary} onChange={(e) => setForm({ ...form, summary: e.target.value })} placeholder="이 씬에서 일어나는 일" /></Field>
          <Field label="나오는 인물" hint="쉼표로 나눠 주세요"><input className="input" value={form.cast} onChange={(e) => setForm({ ...form, cast: e.target.value })} placeholder="인물 이름, 인물 이름" /></Field>
          <Field label="소품·의상"><input className="input" value={form.props} onChange={(e) => setForm({ ...form, props: e.target.value })} placeholder="주황 배낭, 스코프" /></Field>
          <div className="field--wide btnrow"><button className="btn btn--primary">{editId ? "고친 내용 저장" : "씬 넣기"}</button></div>
        </form>
        <datalist id="cut-locs">{locs.rows.map((l) => <option key={l.id} value={l.name} />)}</datalist>
      </Drawer>

      <div className="filterbar">
        <label className="field field--inline">
          <span className="field__label">보기</span>
          <select className="input" value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="all">모든 씬</option>
            {days.rows.map((d) => <option key={d.id} value={d.id}>{d.day_no}회차 ({d.date || "날짜 미정"})</option>)}
          </select>
        </label>
        {shownCuts.length > 0 && (
          <div className="btnrow">
            <button className="btn btn--sm" onClick={() => print("portrait")}><Icon name="print" size={16} /> 세로 인쇄·PDF</button>
            <button className="btn btn--sm" onClick={() => print("landscape")}><Icon name="print" size={16} /> 가로 인쇄·PDF</button>
          </div>
        )}
        {shownCuts.length > 0 && <p className="tally"><span className="mono strong">{okCount}</span> / <span className="mono">{shownCuts.length}</span>컷 OK</p>}
      </div>

      {loading && <Skeleton rows={6} />}
      {(scenes.status === "error" || cuts.status === "error") && <ErrorBox retry={() => { scenes.reload(); cuts.reload(); }} />}
      {!loading && scenes.status === "ok" && shown.length === 0 && (
        filter === "all" ? (
          <Empty title="아직 씬이 없어요" body="시나리오를 붙여 넣으면 AI가 씬과 컷으로 나눠 줘요. 하나씩 넣어도 돼요.">
            <button className="btn btn--primary" onClick={() => setPasting(true)}>시나리오 붙여넣기</button>
            <button className="btn" onClick={() => setAdding(true)}>씬 하나 넣기</button>
          </Empty>
        ) : (
          <Empty title="이 회차에 고른 씬이 없어요" body="일촬표에서 오늘 찍을 씬을 고르면 여기에 나와요."><a className="btn" href={`${base}/directing/callsheet/${filter}`}>일촬표 열기</a></Empty>
        )
      )}

      <div className="scenes">
        {shown.map((s) => {
          const mine = cuts.rows.filter((c) => c.scene_id === s.id);
          return (
            <section key={s.id} className="scene" aria-label={`씬 ${s.scene_no}`}>
              <header className="scene__head">
                <h2>S#{s.scene_no}</h2>
                <span className="tag">{s.dn === "N" ? "밤" : "낮"}</span>
                <span className="tag">{s.ie === "E" ? "실외" : "실내"}</span>
                <span className="muted">{s.place}</span>
                <span className="scene__tools">
                  <button className="iconbtn" aria-label="씬 고치기" onClick={() => startEdit(s)}><Icon name="edit" size={18} /></button>
                  <Confirm label="씬 지우기" onYes={() => scenes.remove(s.id).then(() => cuts.reload()).catch(() => toast("지우지 못했어요."))} />
                </span>
              </header>
              {boardFiles.some((f) => f.scene_no === s.scene_no) && (
                <ul className="scene__boards">
                  {boardFiles.filter((f) => f.scene_no === s.scene_no).map((f) => <li key={f.id}><button type="button" className="scene__board" onClick={() => setView(f)} aria-label={`S#${s.scene_no} 콘티 크게 보기`}>{boards[f.path] ? <img src={boards[f.path]} alt="" loading="lazy" draggable={false} /> : null}</button></li>)}
                </ul>
              )}
              {(s.summary || s.cast_names?.length) ? <p className="scene__sum">{s.summary}{s.cast_names?.length ? <span className="muted"> ({s.cast_names.join(", ")})</span> : null}</p> : null}
              <ul className="cutlist">
                {mine.map((c) => (
                  <li key={c.id} className="cut" data-status={c.status}>
                    <SaveInput className="input input--cutno mono" aria-label="컷 번호" value={c.cut_no} onSave={(v) => cuts.update(c.id, { cut_no: v } as any)} />
                    <div className="cut__main">
                      <SaveInput aria-label="컷 내용" placeholder="컷 내용 (예: 쇼파에 앉는 세영 MS)" value={c.description || ""} onSave={(v) => cuts.update(c.id, { description: v } as any)} />
                      <SaveInput className="input cut__note" aria-label="메모" placeholder="메모 (예: 포커스 아쉬움)" value={c.note || ""} onSave={(v) => cuts.update(c.id, { note: v } as any)} />
                    </div>
                    <div className="cut__takes" aria-label="테이크">
                      <button className="iconbtn" aria-label="테이크 빼기" onClick={() => cuts.update(c.id, { takes: Math.max(0, c.takes - 1) } as any)}><Icon name="minus" size={18} /></button>
                      <span className="mono" aria-live="polite">T{c.takes}</span>
                      <button className="iconbtn" aria-label="테이크 더하기" onClick={() => cuts.update(c.id, { takes: c.takes + 1 } as any)}><Icon name="plus" size={18} /></button>
                    </div>
                    <div className="cut__status" role="group" aria-label="결과">
                      {STATUS.map((st) => <button key={st} className={`stbtn stbtn--${st.toLowerCase()}`} aria-pressed={c.status === st} onClick={() => setStatus(c, st)}>{st}</button>)}
                    </div>
                    <Confirm label="컷 지우기" onYes={() => cuts.remove(c.id).catch(() => toast("지우지 못했어요."))} />
                  </li>
                ))}
              </ul>
              <button className="btn btn--quiet btn--sm" onClick={() => addCut(s)}><Icon name="plus" size={16} /> 컷 추가</button>
            </section>
          );
        })}
      </div>
      <div className="print-area" aria-hidden="true">
        <CutSheetPaper project={project.name} title={dayTitle} scenes={shown} cuts={cuts.rows} orient={orient} />
      </div>
      {view && boards[view.path] && <FileViewer doc={{ name: `S#${view.scene_no} 콘티`, url: boards[view.path], mime: view.mime }} mark={watermarkText(readViewer(key) || { name: "이름 미확인", dept: "" })} who={readViewer(key)?.name} onClose={() => setView(null)} />}
    </main>
  );
}
