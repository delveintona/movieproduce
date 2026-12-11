"use client";
import { useEffect, useRef, useState } from "react";
import { useProject, useRows } from "@/lib/data";
import { BUCKET, isImage, KINDS, signedUrls, sizeLabel, uploadFile, type FileRow } from "@/lib/files";
import type { Scene } from "@/lib/types";
import { Confirm, Empty, ErrorBox, Skeleton, toast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { FileViewer } from "@/components/FileViewer";
import { readViewer, watermarkText } from "@/lib/viewer";

export default function Files() {
  const { db, project, key } = useProject();
  const [view, setView] = useState<FileRow | null>(null);
  const viewer = readViewer(key);
  const canView = (f: FileRow) => isImage(f) || f.mime === "application/pdf" || /\.pdf$/i.test(f.name);
  const files = useRows<FileRow>("files", [{ col: "created_at", asc: false }]);
  const scenes = useRows<Scene>("scenes", [{ col: "sort" }]);
  const [kind, setKind] = useState<string>("대본");
  const [sceneNo, setSceneNo] = useState("");
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState("");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const shown = files.rows.filter((f) => f.kind === kind);
  useEffect(() => {
    const need = files.rows.map((f) => f.path).filter((p) => !urls[p]);
    if (need.length) signedUrls(db, need).then((u) => setUrls((x) => ({ ...x, ...u })));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [files.rows, db]);

  const upload = async (list: FileList | File[]) => {
    const arr = Array.from(list);
    if (!arr.length) return;
    for (let i = 0; i < arr.length; i++) {
      const f = arr[i];
      if (f.size > 50 * 1048576) { toast(`${f.name}: 50MB보다 커서 못 올려요.`); continue; }
      setBusy(`${i + 1}/${arr.length} 올리는 중`);
      try {
        const row = await uploadFile(db, project.id, f, kind, kind === "콘티" ? sceneNo : undefined);
        files.setRows((r) => [row, ...r]);
      } catch { toast(`${f.name}을(를) 올리지 못했어요.`); }
    }
    setBusy("");
    if (input.current) input.current.value = "";
  };

  const remove = async (f: FileRow) => {
    await db.storage.from(BUCKET).remove([f.path]);
    files.remove(f.id).catch(() => toast("지우지 못했어요."));
  };

  const groups = kind === "콘티"
    ? [...new Set(shown.map((f) => f.scene_no || ""))].sort((a, b) => (a || "~").localeCompare(b || "~", "ko", { numeric: true }))
    : [""];

  return (
    <main className="page">
      <div className="page__head page__head--row">
        <div>
          <h1>대본·콘티</h1>
          <p className="muted">PDF나 사진을 올리면 팀 모두가 휴대폰에서 바로 열어 봐요. 콘티는 씬 번호를 붙이면 컷 체크 화면에도 같이 나와요.</p>
        </div>
      </div>

      <div className="filterbar">
        <div className="seg" role="tablist" aria-label="자료 종류">
          {KINDS.map((k) => <button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>{k} <span className="mono">{files.rows.filter((f) => f.kind === k).length}</span></button>)}
        </div>
      </div>

      <label data-tour="drop" className={`drop${drag ? " is-drag" : ""}`}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); upload(e.dataTransfer.files); }}>
        <input ref={input} type="file" multiple accept={kind === "대본" ? ".pdf,.hwp,.hwpx,.doc,.docx,.txt,.fdx,image/*" : "image/*,.pdf"} onChange={(e) => e.target.files && upload(e.target.files)} className="visually-hidden" />
        <span className="drop__icon"><Icon name="plus" size={24} /></span>
        <span className="strong">{busy || `${kind} 올리기`}</span>
        <span className="muted">{kind === "대본" ? "PDF, 한글, 워드 파일" : "사진이나 PDF, 여러 장 한 번에"}. 여기로 끌어 놓거나 눌러서 고르세요.</span>
      </label>
      {kind === "콘티" && (
        <div className="row-form row-form--narrow">
          <label className="field field--inline"><span className="field__label">씬 번호</span>
            <input className="input mono" value={sceneNo} onChange={(e) => setSceneNo(e.target.value)} placeholder="예: 15 (선택)" list="board-scenes" />
          </label>
          <datalist id="board-scenes">{scenes.rows.map((s) => <option key={s.id} value={s.scene_no} />)}</datalist>
        </div>
      )}

      {files.status === "loading" && <Skeleton rows={4} />}
      {files.status === "error" && <ErrorBox retry={files.reload} />}
      {files.status === "ok" && shown.length === 0 && <Empty title={`아직 올린 ${kind}이 없어요`} body={kind === "콘티" ? "씬 번호를 적고 콘티 사진을 올리면 컷 체크 화면에서 그 씬 옆에 보여요." : "최신 버전을 올리면 위에 쌓여요. 이전 버전은 지워도 되고 둬도 돼요."} />}

      {groups.map((g) => {
        const list = shown.filter((f) => kind !== "콘티" || (f.scene_no || "") === g);
        if (!list.length) return null;
        return (
          <section key={g || "none"} className="filegroup">
            {kind === "콘티" && <h2>{g ? `S#${g}` : "씬 번호 없음"}</h2>}
            <ul className={kind === "콘티" ? "boards" : "filelist"}>
              {list.map((f) => isImage(f) && kind === "콘티" ? (
                <li key={f.id} className="board">
                  <button type="button" className="board__img" onClick={() => setView(f)} aria-label={`${f.name} 크게 보기`}>{urls[f.path] ? <img src={urls[f.path]} alt="" loading="lazy" draggable={false} /> : null}</button>
                  <div className="board__foot"><span className="small muted">{f.name}</span><Confirm label={`${f.name} 지우기`} onYes={() => remove(f)} /></div>
                </li>
              ) : (
                <li key={f.id} className="filerow">
                  <Icon name={isImage(f) ? "camera" : "sheet"} />
                  {canView(f) ? <button type="button" className="filerow__name filerow__open" onClick={() => setView(f)}>{f.name}</button> : <a href={urls[f.path]} target="_blank" rel="noreferrer" className="filerow__name">{f.name}</a>}
                  <span className="muted small mono">{sizeLabel(f.size)}</span>
                  <span className="muted small">{new Date(f.created_at).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" })}</span>
                  <Confirm label={`${f.name} 지우기`} onYes={() => remove(f)} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {view && urls[view.path] && <FileViewer doc={{ name: view.name, url: urls[view.path], mime: view.mime }} mark={watermarkText(viewer || { name: "이름 미확인", dept: "" })} who={viewer?.name} onClose={() => setView(null)} />}
    </main>
  );
}
