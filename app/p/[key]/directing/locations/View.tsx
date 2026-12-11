"use client";
import { useEffect, useState } from "react";
import { askAI, useProject, useRows } from "@/lib/data";
import type { Location, Scene, ShootDay, Supply } from "@/lib/types";
import { Confirm, copyText, Drawer, Empty, ErrorBox, Field, Skeleton, toast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { distanceLabel, findParking, MAX_SPOTS, orderedSpots, parkingLine, spotMapUrl, spotQuery } from "@/lib/parking";
import { shortMap } from "@/lib/maplink";
import { SUPPLY_KINDS, supplyLine } from "@/lib/supplies";
import { findNearby, isStale } from "@/lib/nearby";
import { NearbyList } from "@/components/NearbyList";
import { shortDate } from "@/lib/schedule";
import { shareText } from "@/lib/share";

const STATUSES = ["후보", "확정", "불가"];
const blank = { name: "", address: "", status: "후보", contact_name: "", contact_phone: "", parking: "", facilities: "", note: "" };

export default function Locations() {
  const locs = useRows<Location>("locations");
  const { project, key } = useProject();
  const scenes = useRows<Scene>("scenes", [{ col: "sort" }, { col: "created_at" }]);
  const days = useRows<ShootDay>("shoot_days", [{ col: "day_no" }]);
  const [open, setOpen] = useState(false);
  const [paste, setPaste] = useState(false);
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState("전체");
  const [finding, setFinding] = useState<Record<string, boolean>>({});
  const [nbBusy, setNbBusy] = useState<Record<string, boolean>>({});
  const [nbTried] = useState(() => new Set<string>());
  /** Looks up restaurants and convenience stores around one place and keeps them on the location. */
  const nearby = async (l: Location, quiet = true) => {
    if (!l.address && !l.name) return;
    setNbBusy((b) => ({ ...b, [l.id]: true }));
    const { data, error } = await findNearby(l.address || "", l.name);
    setNbBusy((b) => ({ ...b, [l.id]: false }));
    if (error || !data) { if (!quiet) toast(error || "주변 가게를 찾지 못했어요."); return; }
    try { await locs.update(l.id, { nearby: data } as any); if (!quiet) toast(`${l.name} 근처 식당 ${data.food.length}곳, 편의점 ${data.store.length}곳을 찾았어요.`); } catch {}
  };
  // Every place with an address gets its surroundings filled in on its own, one at a time.
  useEffect(() => {
    if (locs.status !== "ok") return;
    const todo = locs.rows.filter((l) => l.address && l.status !== "불가" && isStale(l.nearby) && !nbTried.has(l.id));
    if (!todo.length) return;
    todo.forEach((l) => nbTried.add(l.id));
    (async () => { for (const l of todo) await nearby(l); })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locs.status, locs.rows]);
  const [supFor, setSupFor] = useState<Location | null>(null);
  const [sup, setSup] = useState<Supply[]>([]);

  /** Short map links are made ahead of time, so sharing on a phone happens on the same tap. */
  const placeQuery = (l: Location) => (l.address ? `${l.name} ${l.address}` : l.name);
  const spotNeedsLink = (s: { url?: string }) => !s.url;
  useEffect(() => {
    for (const l of locs.rows) {
      shortMap(key, placeQuery(l));
      for (const s of orderedSpots(l.parking_spots).slice(0, MAX_SPOTS)) if (spotNeedsLink(s)) shortMap(key, spotQuery(s));
    }
  }, [locs.rows, key]);

  const openSupplies = (l: Location) => { setSupFor(l); setSup(l.supplies?.length ? l.supplies.map((s) => ({ ...s })) : []); setOpen(false); setPaste(false); };
  const setRow = (i: number, patch: Partial<Supply>) => setSup((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const saveSupplies = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supFor) return;
    const clean = sup.map((s) => ({ what: s.what.trim(), when: s.when?.trim() || "", where: s.where?.trim() || "", who: s.who?.trim() || "" })).filter((s) => s.what);
    try { await locs.update(supFor.id, { supplies: clean } as any); toast(clean.length ? `${supFor.name} 준비 ${clean.length}가지를 저장했어요.` : "준비 항목을 비웠어요."); setSupFor(null); }
    catch { toast("저장하지 못했어요."); }
  };

  /** Looks up parking around one place and keeps the list on the location. */
  const lookup = async (l: Pick<Location, "id" | "name" | "address">, quiet = false) => {
    if (!l.address && !l.name) return false;
    setFinding((f) => ({ ...f, [l.id]: true }));
    const { data, source, error } = await findParking(l.address || "", l.name);
    setFinding((f) => ({ ...f, [l.id]: false }));
    if (error || !data) { if (!quiet) toast(error || "주차장을 찾지 못했어요."); return false; }
    try { await locs.update(l.id, { parking_spots: data } as any); } catch { toast("저장하지 못했어요."); return false; }
    if (!quiet) toast(data.length ? `${l.name} 근처 주차장 ${data.length}곳을 넣었어요.${source === "ai" ? " 웹 검색 결과라 한 번 확인해 주세요." : ""}` : `${l.name} 2km 안에 등록된 주차장이 없어요.`);
    return true;
  };
  const lookupMany = async (list: Pick<Location, "id" | "name" | "address">[]) => {
    let n = 0;
    for (const l of list) if (await lookup(l, true)) n++;
    if (list.length) toast(n ? `${n}곳의 주변 주차장을 찾아 넣었어요.` : "주차장을 찾지 못했어요. 주소를 확인해 주세요.");
  };
  /** Marks one spot as the team's parking; clicking it again releases it. */
  const choose = async (l: Location, idx: number) => {
    const list = orderedSpots(l.parking_spots);
    const was = !!list[idx]?.chosen;
    const next = list.map((s, i) => ({ ...s, chosen: !was && i === idx }));
    try { await locs.update(l.id, { parking_spots: next } as any); toast(was ? "주차장 확정을 풀었어요." : `${list[idx].name}을 주차장으로 확정했어요.`); }
    catch { toast("저장하지 못했어요."); }
  };

  /** Scenes shot at this place, with the shoot day when one is planned. */
  const scenesAt = (l: Location) => scenes.rows.filter((s) => s.location_id === l.id || (!!s.place && (s.place.includes(l.name) || l.name.includes(s.place))));
  const share = async (l: Location) => {
    const spots = orderedSpots(l.parking_spots).slice(0, MAX_SPOTS);
    const [mapUrl, ...spotUrls] = await Promise.all([shortMap(key, placeQuery(l)), ...spots.map((s) => (s.url ? Promise.resolve(s.url) : shortMap(key, spotQuery(s))))]);
    const lines = [`[${project.name}] 로케 안내`, "", `장소: ${l.name}`];
    if (l.address) lines.push(`주소: ${l.address}`);
    lines.push(`지도: ${mapUrl}`);
    if (spots.length) {
      lines.push("", spots.some((s) => s.chosen) ? "주차" : "주차 (확정 전)");
      spots.forEach((s, i) => lines.push(`${i + 1}. ${parkingLine(s)}${s.chosen ? " (확정)" : ""}`, `   ${spotUrls[i]}`));
    } else if (l.parking) lines.push("", `주차: ${l.parking}`);
    if (l.supplies?.length) {
      lines.push("", "식사·물·간식");
      for (const s of l.supplies) lines.push(supplyLine(s));
    }
    const sc = scenesAt(l);
    if (sc.length) {
      lines.push("", "촬영 씬");
      const byDay = new Map<string, Scene[]>();
      for (const s of sc) {
        const d = days.rows.find((x) => (x.data?.scene_ids || []).includes(s.id));
        const k = d ? `${d.date ? shortDate(d.date) + " " : ""}${d.day_no}회차` : "날짜 미정";
        byDay.set(k, [...(byDay.get(k) || []), s]);
      }
      for (const [k, list] of byDay) {
        lines.push(`${k}`);
        for (const s of list) lines.push(`  S#${s.scene_no} ${s.dn}/${s.ie} ${s.summary || ""}`.trimEnd());
      }
    }
    if (l.facilities) lines.push("", `시설: ${l.facilities}`);
    if (l.contact_name || l.contact_phone) lines.push(`현장 담당: ${[l.contact_name, l.contact_phone].filter(Boolean).join(" ")}`);
    if (l.note) lines.push(`메모: ${l.note}`);
    shareText(`${l.name} 로케 안내`, lines.join("\n"));
  };

  const missing = locs.rows.filter((l) => l.address && !(l.parking_spots || []).length && l.status !== "불가");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast("장소 이름을 적어 주세요.");
    try {
      const before = editId ? locs.rows.find((l) => l.id === editId) : null;
      let target: Location | null = null;
      if (editId) { await locs.update(editId, form as any); if (before && (before.address || "") !== form.address) target = { ...before, ...form } as Location; }
      else { const [row] = await locs.insert(form as any); target = row || null; }
      setForm(blank); setEditId(null); setOpen(false);
      if (target?.address) lookup(target);
    } catch { toast("저장하지 못했어요."); }
  };

  const importText = async () => {
    if (!text.trim()) return toast("헌팅 메모를 붙여 넣어 주세요.");
    setBusy(true);
    const { data, error } = await askAI<any[]>("locations", { text });
    if (error || !Array.isArray(data) || !data.length) { setBusy(false); return toast(error || "장소를 찾지 못했어요."); }
    try {
      const rows = await locs.insert(data.map((l) => ({ ...blank, ...l, status: "후보" })) as any);
      toast(`장소 ${data.length}곳을 후보로 넣었어요. 주변 주차장도 찾고 있어요.`); setText(""); setPaste(false);
      lookupMany(rows.filter((r) => r.address));
    } catch { toast("저장하지 못했어요."); }
    setBusy(false);
  };

  const shown = filter === "전체" ? locs.rows : locs.rows.filter((l) => l.status === filter);
  const mapUrl = (l: Location) => `https://map.naver.com/p/search/${encodeURIComponent(l.address || l.name)}`;

  return (
    <main className="page">
      <div className="page__head page__head--row" data-tour="head">
        <div>
          <h1>로케이션</h1>
          <p className="muted">헌팅한 곳을 후보로 넣고, 섭외되면 확정으로 바꾸세요. 주소를 넣으면 주변 주차장을 알아서 찾아 둬요.</p>
        </div>
        <div className="btnrow">
          <button className="btn" onClick={() => { setPaste((v) => !v); setOpen(false); setSupFor(null); }}><Icon name="wand" size={18} /> 헌팅 메모 붙여넣기</button>
          <button className="btn btn--primary" onClick={() => { setOpen((v) => !v); setPaste(false); setSupFor(null); setEditId(null); setForm(blank); }}><Icon name="plus" size={18} /> 장소 추가</button>
        </div>
      </div>

      <Drawer open={paste} title="헌팅 메모 붙여넣기" onClose={() => setPaste(false)}>
        <textarea className="input textarea" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={"장소 이름, 주소, 주차, 화장실, 담당자 연락처"} />
        <div className="btnrow"><button className="btn btn--primary" onClick={importText} disabled={busy}>{busy ? "정리하는 중" : "장소로 넣기"}</button></div>
      </Drawer>

      <Drawer open={!!supFor} title={supFor ? `${supFor.name} 식사·물·간식` : "식사·물·간식"} onClose={() => setSupFor(null)}>
        <form onSubmit={saveSupplies} className="supform">
          <div className="supform__quick" role="group" aria-label="자주 쓰는 항목 넣기">
            {SUPPLY_KINDS.map((k) => <button type="button" key={k} className="chipbtn" onClick={() => setSup((list) => [...list, { what: k, when: "", where: "", who: "" }])}><Icon name="plus" size={14} /> {k}</button>)}
          </div>
          {sup.length === 0 && <p className="muted small">위에서 고르거나 직접 넣으세요. 예: 점심 12:30, 근처 ○○식당, 제작부</p>}
          {sup.map((s, i) => (
            <fieldset key={i} className="suprow">
              <legend className="sr-only">{s.what || "항목"} {i + 1}</legend>
              <Field label="무엇"><input className="input" value={s.what} onChange={(e) => setRow(i, { what: e.target.value })} placeholder="점심" /></Field>
              <Field label="언제"><input className="input" value={s.when || ""} onChange={(e) => setRow(i, { when: e.target.value })} placeholder="12:30" /></Field>
              <Field label="어디서"><input className="input" value={s.where || ""} onChange={(e) => setRow(i, { where: e.target.value })} placeholder="근처 ○○식당, 도보 3분" /></Field>
              <Field label="누가 준비"><input className="input" value={s.who || ""} onChange={(e) => setRow(i, { who: e.target.value })} placeholder="제작부" /></Field>
              <button type="button" className="iconbtn suprow__x" aria-label={`${s.what || "항목"} 빼기`} onClick={() => setSup((list) => list.filter((_, j) => j !== i))}><Icon name="x" size={16} /></button>
            </fieldset>
          ))}
          <div className="btnrow"><button className="btn btn--primary">저장</button><button type="button" className="btn" onClick={() => setSupFor(null)}>닫기</button></div>
        </form>
      </Drawer>

      <Drawer open={open} title={editId ? "장소 고치기" : "장소 추가"} onClose={() => { setOpen(false); setEditId(null); }}>
        <form onSubmit={save} className="grid-form">
          <Field label="장소 이름"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="장소 이름" autoFocus /></Field>
          <Field label="상태">
            <div className="seg">{STATUSES.map((s) => <button type="button" key={s} aria-pressed={form.status === s} onClick={() => setForm({ ...form, status: s })}>{s}</button>)}</div>
          </Field>
          <Field label="주소" wide><input className="input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="주소" /></Field>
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

      {missing.length > 0 && (
        <p className="parkhint">
          <span>주소는 있는데 주차장을 아직 안 찾은 곳이 {missing.length}곳 있어요.</span>
          <button className="btn btn--sm" onClick={() => lookupMany(missing)} disabled={missing.some((l) => finding[l.id])}><Icon name="car" size={16} /> {missing.some((l) => finding[l.id]) ? "찾는 중" : "한 번에 찾기"}</button>
        </p>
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
            <div className="sup">
              <h3 className="sup__title"><Icon name="cup" size={16} /> 식사·물·간식</h3>
              {l.supplies?.length ? (
                <ul className="sup__list">
                  {l.supplies.map((s, i) => (
                    <li key={i}><span className="sup__what">{s.what}</span><span className="sup__when">{s.when || "시간 미정"}</span><span className="sup__where">{[s.where, s.who && `${s.who} 준비`].filter(Boolean).join(", ") || "장소 미정"}</span></li>
                  ))}
                </ul>
              ) : <p className="sup__empty">언제 어디서 먹고 마시는지 적어 두면 다들 미리 알 수 있어요.</p>}
              <button className="btn btn--sm btn--quiet sup__edit" onClick={() => openSupplies(l)}><Icon name={l.supplies?.length ? "edit" : "plus"} size={16} /> {l.supplies?.length ? "준비 고치기" : "준비 넣기"}</button>
            </div>
            {(l.parking_spots || []).length > 0 && (
              <div className="park">
                <h3 className="park__title"><Icon name="car" size={16} /> 근처 주차장</h3>
                <ol className="park__list">
                  {orderedSpots(l.parking_spots).slice(0, MAX_SPOTS).map((s, i) => (
                    <li key={i} data-chosen={s.chosen ? "1" : "0"}>
                      <a href={spotMapUrl(s)} target="_blank" rel="noreferrer" className="park__name">{s.name}</a>
                      {s.distance ? <span className="park__dist mono">{distanceLabel(s.distance)}</span> : null}
                      <button className={`park__pick${s.chosen ? " is-on" : ""}`} aria-pressed={!!s.chosen} onClick={() => choose(l, i)}>{s.chosen ? <><Icon name="check" size={14} /> 확정</> : "여기로 확정"}</button>
                      {s.address || s.note ? <span className="park__addr">{[s.address, s.note].filter(Boolean).join(", ")}</span> : null}
                    </li>
                  ))}
                </ol>
              </div>
            )}
            {l.address && l.status !== "불가" && <NearbyList n={l.nearby} finding={nbBusy[l.id]} onRefresh={() => nearby(l, false)} />}
            <div className="loc__tools">
              <button className="btn btn--sm" onClick={() => share(l)}><Icon name="share" size={16} /> 로케 공유</button>
              <a className="btn btn--sm btn--quiet" href={mapUrl(l)} target="_blank" rel="noreferrer"><Icon name="map" size={16} /> 지도</a>
              <button className="btn btn--sm btn--quiet" onClick={async () => copyText([l.name, l.address, await shortMap(key, placeQuery(l))].filter(Boolean).join("\n"), "주소와 지도 링크를 복사했어요")}><Icon name="copy" size={16} /> 주소·지도 복사</button>
              <button className="btn btn--sm btn--quiet" onClick={() => lookup(l)} disabled={finding[l.id]}><Icon name="car" size={16} /> {finding[l.id] ? "주차장 찾는 중" : (l.parking_spots || []).length ? "주차장 다시 찾기" : "주차장 찾기"}</button>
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
