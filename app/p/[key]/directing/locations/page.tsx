"use client";
import { useState } from "react";
import { askAI, useRows } from "@/lib/data";
import type { Location } from "@/lib/types";
import { Confirm, copyText, Drawer, Empty, ErrorBox, Field, Skeleton, toast } from "@/components/ui";
import { Icon } from "@/components/Icon";

const STATUSES = ["후보", "확정", "불가"];
const blank = { name: "", address: "", status: "후보", contact_name: "", contact_phone: "", parking: "", facilities: "", note: "" };

export default function Locations() {
  const locs = useRows<Location>("locations");
  const [open, setOpen] = useState(false);
  const [paste, setPaste] = useState(false);
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("전체");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast("장소 이름을 적어 주세요.");
    try {
      if (editId) await locs.update(editId, form as any); else await locs.insert(form as any);
      setForm(blank); setEditId(null); setOpen(false);
    } catch { toast("저장하지 못했어요."); }
  };

  const importText = async () => {
    if (!text.trim()) return toast("헌팅 메모를 붙여 넣어 주세요.");
    setBusy(true);
    const { data, error } = await askAI<any[]>("locations", { text });
    if (error || !Array.isArray(data) || !data.length) { setBusy(false); return toast(error || "장소를 찾지 못했어요."); }
    try { await locs.insert(data.map((l) => ({ ...blank, ...l, status: "후보" })) as any); toast(`장소 ${data.length}곳을 후보로 넣었어요.`); setText(""); setPaste(false); }
    catch { toast("저장하지 못했어요."); }
    setBusy(false);
  };

  const shown = filter === "전체" ? locs.rows : locs.rows.filter((l) => l.status === filter);
  const mapUrl = (l: Location) => `https://map.naver.com/p/search/${encodeURIComponent(l.address || l.name)}`;

  return (
    <main className="page">
      <div className="page__head page__head--row">
        <div>
          <h1>로케이션</h1>
          <p className="muted">헌팅한 곳을 후보로 넣고, 섭외되면 확정으로 바꾸세요. 확정된 곳은 씬과 일촬표에서 골라 쓸 수 있어요.</p>
        </div>
        <div className="btnrow">
          <button className="btn" onClick={() => { setPaste((v) => !v); setOpen(false); }}><Icon name="wand" size={18} /> 헌팅 메모 붙여넣기</button>
          <button className="btn btn--primary" onClick={() => { setOpen((v) => !v); setPaste(false); setEditId(null); setForm(blank); }}><Icon name="plus" size={18} /> 장소 추가</button>
        </div>
      </div>

      <Drawer open={paste} title="헌팅 메모 붙여넣기" onClose={() => setPaste(false)}>
        <textarea className="input textarea" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={"대대제방 - 창녕군 이방면 ... 주차 가능, 화장실 없음, 관리인 김OO 010-...."} />
        <div className="btnrow"><button className="btn btn--primary" onClick={importText} disabled={busy}>{busy ? "정리하는 중" : "장소로 넣기"}</button></div>
      </Drawer>

      <Drawer open={open} title={editId ? "장소 고치기" : "장소 추가"} onClose={() => { setOpen(false); setEditId(null); }}>
        <form onSubmit={save} className="grid-form">
          <Field label="장소 이름"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="아카시아 숲" autoFocus /></Field>
          <Field label="상태">
            <div className="seg">{STATUSES.map((s) => <button type="button" key={s} aria-pressed={form.status === s} onClick={() => setForm({ ...form, status: s })}>{s}</button>)}</div>
          </Field>
          <Field label="주소" wide><input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="경남 창녕군 이방면 옥천리 755-3" /></Field>
          <Field label="담당자"><input className="input" value={form.contact_name} onChange={(e) => setForm({ ...form, contact_name: e.target.value })} /></Field>
          <Field label="담당자 번호"><input className="input mono" type="tel" value={form.contact_phone} onChange={(e) => setForm({ ...form, contact_phone: e.target.value })} /></Field>
          <Field label="주차"><input className="input" value={form.parking} onChange={(e) => setForm({ ...form, parking: e.target.value })} placeholder="승합차 3대 가능" /></Field>
          <Field label="화장실·전기"><input className="input" value={form.facilities} onChange={(e) => setForm({ ...form, facilities: e.target.value })} placeholder="화장실 도보 5분, 전기 없음" /></Field>
          <Field label="메모" wide><textarea className="input textarea" rows={3} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="촬영 가능 시간, 소음, 허가" /></Field>
          <div className="field--wide btnrow"><button className="btn btn--primary">저장</button></div>
        </form>
      </Drawer>

      {locs.rows.length > 0 && (
        <div className="filterbar">
          <div className="seg" role="group" aria-label="상태로 보기">
            {["전체", ...STATUSES].map((s) => <button key={s} aria-pressed={filter === s} onClick={() => setFilter(s)}>{s} <span className="mono">{s === "전체" ? locs.rows.length : locs.rows.filter((l) => l.status === s).length}</span></button>)}
          </div>
        </div>
      )}

      {locs.status === "loading" && <Skeleton rows={5} />}
      {locs.status === "error" && <ErrorBox retry={locs.reload} />}
      {locs.status === "ok" && locs.rows.length === 0 && (
        <Empty title="아직 장소가 없어요" body="헌팅 다녀온 메모를 붙여 넣으면 장소별로 나눠 넣어요.">
          <button className="btn btn--primary" onClick={() => setOpen(true)}>장소 추가</button>
          <button className="btn" onClick={() => setPaste(true)}>메모 붙여넣기</button>
        </Empty>
      )}

      <ul className="locs">
        {shown.map((l) => (
          <li key={l.id} className="loc" data-status={l.status}>
            <div className="loc__head">
              <h2>{l.name}</h2>
              <span className={`tag ${l.status === "확정" ? "tag--ok" : l.status === "불가" ? "tag--off" : ""}`}>{l.status}</span>
            </div>
            {l.address && <p className="loc__addr">{l.address}</p>}
            <dl className="loc__facts">
              {l.contact_name || l.contact_phone ? <><dt>담당</dt><dd>{l.contact_name} {l.contact_phone && <a className="mono" href={`tel:${l.contact_phone.replace(/\D/g, "")}`}>{l.contact_phone}</a>}</dd></> : null}
              {l.parking ? <><dt>주차</dt><dd>{l.parking}</dd></> : null}
              {l.facilities ? <><dt>시설</dt><dd>{l.facilities}</dd></> : null}
              {l.note ? <><dt>메모</dt><dd>{l.note}</dd></> : null}
            </dl>
            <div className="loc__tools">
              <a className="btn btn--sm btn--quiet" href={mapUrl(l)} target="_blank" rel="noreferrer"><Icon name="map" size={16} /> 지도</a>
              {l.address && <button className="btn btn--sm btn--quiet" onClick={() => copyText(l.address!, "주소를 복사했어요")}><Icon name="copy" size={16} /> 주소 복사</button>}
              <span className="loc__right">
                <button className="iconbtn" aria-label={`${l.name} 고치기`} onClick={() => { setEditId(l.id); setOpen(true); setForm(Object.fromEntries(Object.keys(blank).map((k) => [k, (l as any)[k] ?? ""])) as any); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Icon name="edit" size={18} /></button>
                <Confirm label={`${l.name} 지우기`} onYes={() => locs.remove(l.id).catch(() => toast("지우지 못했어요."))} />
              </span>
            </div>
          </li>
        ))}
      </ul>
    </main>
  );
}
