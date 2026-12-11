"use client";
import { useState } from "react";
import { askAI, useRows } from "@/lib/data";
import { DEPTS, type Person } from "@/lib/types";
import { guessDept, looseContacts } from "@/lib/schedule";
import { Confirm, copyText, Drawer, Empty, ErrorBox, Field, Skeleton, toast } from "@/components/ui";
import { Icon } from "@/components/Icon";

const blank = { name: "", dept: "연출부", role: "", phone: "", email: "", character: "" };
const fmtPhone = (p: string) => {
  const d = p.replace(/\D/g, "");
  return d.length === 11 ? `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}` : d.length === 10 ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : p;
};

export default function Contacts() {
  const people = useRows<Person>("people", [{ col: "sort" }, { col: "created_at" }]);
  const viewers = useRows<{ id: string; name: string; dept: string; via: string; last_seen: string }>("viewers", [{ col: "last_seen", asc: false }]);
  const right = (p: Person, k: "can_script" | "can_board") => people.update(p.id, { [k]: !(p[k] ?? true) } as any).catch(() => toast("바꾸지 못했어요."));
  const known = new Set(people.rows.map((p) => p.name));
  const strangers = viewers.rows.filter((v) => !known.has(v.name));
  const addViewer = (v: { name: string; dept: string }) => people.insert({ name: v.name, dept: DEPTS.includes(v.dept as any) ? v.dept : "기타", role: "", phone: "", sort: people.rows.length } as any)
    .then(() => toast(`${v.name} 님을 연락처에 넣었어요. 대본·콘티 권한은 아래에서 바꿀 수 있어요.`)).catch(() => toast("넣지 못했어요."));
  const [open, setOpen] = useState(false);
  const [paste, setPaste] = useState(false);
  const [form, setForm] = useState(blank);
  const [editId, setEditId] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return toast("이름을 적어 주세요.");
    const vals = { ...form, name: form.name.trim(), phone: fmtPhone(form.phone.trim()) };
    try {
      if (editId) await people.update(editId, vals as any);
      else await people.insert({ ...vals, sort: people.rows.length } as any);
      setForm({ ...blank, dept: form.dept }); setEditId(null);
      if (editId) setOpen(false);
      toast(editId ? "고쳤어요" : `${vals.name} 님을 넣었어요`);
    } catch { toast("저장하지 못했어요."); }
  };

  const importText = async () => {
    if (!text.trim()) return toast("연락처 글을 붙여 넣어 주세요.");
    setBusy(true);
    let list: any[] | undefined;
    const ai = await askAI<any[]>("contacts", { text });
    if (Array.isArray(ai.data) && ai.data.length) list = ai.data;
    else list = looseContacts(text);
    if (!list.length) { setBusy(false); return toast(ai.error || "전화번호를 찾지 못했어요."); }
    try {
      await people.insert(list.map((p, i) => ({
        name: p.name || "이름 없음", dept: DEPTS.includes(p.dept) ? p.dept : guessDept(p.role), role: p.role || "",
        phone: fmtPhone(p.phone || ""), email: p.email || "", character: p.character || "", sort: people.rows.length + i,
      })) as any);
      toast(`${list.length}명을 넣었어요${ai.error ? " (AI 없이 번호만 읽었어요)" : ""}. 부서가 맞는지 확인해 주세요.`);
      setText(""); setPaste(false);
    } catch { toast("저장하지 못했어요."); }
    setBusy(false);
  };

  const shown = people.rows.filter((p) => !q || `${p.name}${p.role}${p.dept}${p.phone}${p.character}`.includes(q));
  const groups = DEPTS.map((d) => ({ dept: d, list: shown.filter((p) => p.dept === d) })).filter((g) => g.list.length);
  const others = shown.filter((p) => !DEPTS.includes(p.dept as any));
  if (others.length) groups.push({ dept: "기타" as any, list: others });

  const allText = () => people.rows.map((p) => `${p.dept} ${p.role || ""} ${p.name}${p.character ? `(${p.character})` : ""} ${p.phone || ""}`.replace(/\s+/g, " ").trim()).join("\n");

  return (
    <main className="page">
      <div className="page__head page__head--row" data-tour="head">
        <div>
          <h1>연락처</h1>
          <p className="muted">여기 넣은 스태프는 일촬표 스태프 명단에, 배우는 배우 콜타임에 자동으로 들어가요.</p>
        </div>
        <div className="btnrow">
          <button className="btn" onClick={() => { setPaste((v) => !v); setOpen(false); }}><Icon name="wand" size={18} /> 단톡방 글 붙여넣기</button>
          <button className="btn btn--primary" onClick={() => { setOpen((v) => !v); setPaste(false); setEditId(null); setForm(blank); }}><Icon name="plus" size={18} /> 한 명 추가</button>
        </div>
      </div>

      <Drawer open={paste} title="연락처 글 붙여넣기" onClose={() => setPaste(false)}>
        <p className="muted">스태프 리스트, 단톡방 공지, 엑셀에서 복사한 글을 그대로 붙여 넣으세요. 이름, 직책, 번호를 나눠 넣어요.</p>
        <textarea className="input textarea" rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder={"이름 직책 전화번호\n이름 직책 전화번호"} />
        <div className="btnrow"><button className="btn btn--primary" onClick={importText} disabled={busy}>{busy ? "나누는 중" : "연락처로 넣기"}</button></div>
      </Drawer>

      <Drawer open={open} title={editId ? "연락처 고치기" : "한 명 추가"} onClose={() => { setOpen(false); setEditId(null); }}>
        <form onSubmit={save} className="grid-form">
          <Field label="이름"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
          <Field label="부서">
            <select className="input" value={form.dept} onChange={(e) => setForm({ ...form, dept: e.target.value })}>{DEPTS.map((d) => <option key={d}>{d}</option>)}</select>
          </Field>
          <Field label={form.dept === "배우" ? "배역" : "직책"}>
            {form.dept === "배우"
              ? <input className="input" value={form.character} onChange={(e) => setForm({ ...form, character: e.target.value })} placeholder="배역 이름" />
              : <input className="input" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="조감독, 1ST AC" />}
          </Field>
          <Field label="전화번호"><input className="input mono" type="tel" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="010-0000-0000" /></Field>
          <Field label="이메일 (선택)" wide><input className="input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <div className="field--wide btnrow"><button className="btn btn--primary">{editId ? "저장" : "넣고 한 명 더"}</button></div>
        </form>
      </Drawer>

      {people.rows.length > 0 && (
        <div className="filterbar">
          <input className="input" type="search" aria-label="연락처 찾기" placeholder="이름, 직책, 번호로 찾기" value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn btn--quiet" onClick={() => copyText(allText(), "전체 연락처를 복사했어요")}><Icon name="copy" size={18} /> 전체 복사</button>
        </div>
      )}

      {people.status === "loading" && <Skeleton rows={6} />}
      {people.status === "error" && <ErrorBox retry={people.reload} />}
      {people.status === "ok" && people.rows.length === 0 && (
        <Empty title="아직 연락처가 없어요" body="스태프 리스트를 통째로 붙여 넣으면 한 번에 들어가요.">
          <button className="btn btn--primary" onClick={() => setPaste(true)}>글 붙여넣기</button>
          <button className="btn" onClick={() => setOpen(true)}>한 명씩 넣기</button>
        </Empty>
      )}
      {people.status === "ok" && people.rows.length > 0 && shown.length === 0 && <p className="muted">‘{q}’에 맞는 사람이 없어요.</p>}

      {people.status === "ok" && people.rows.length > 0 && (
        <p className="muted small rights__lead" data-tour="rights">이름 옆 <span className="strong">대본</span>, <span className="strong">콘티</span>를 눌러 개인용 링크에서 볼 수 있는 것을 정해요. 초록색이 볼 수 있는 상태예요.</p>
      )}

      {strangers.length > 0 && (
        <section className="group visitors" aria-labelledby="g-vis">
          <h2 id="g-vis">링크로 들어왔지만 명단에 없는 사람 <span className="muted mono">{strangers.length}</span></h2>
          <p className="muted small">명단에 없으면 대본과 콘티를 볼 수 없어요. 아는 사람이면 연락처에 넣어 주세요.</p>
          <ul className="people">
            {strangers.map((v) => (
              <li key={v.id} className="person">
                <div className="person__who"><span className="strong">{v.name}</span><span className="muted">{v.dept} / {v.via} 링크 / {new Date(v.last_seen).toLocaleDateString("ko-KR", { month: "numeric", day: "numeric" })}</span></div>
                <span />
                <div className="person__tools"><button className="btn btn--sm" onClick={() => addViewer(v)}><Icon name="plus" size={16} /> 연락처에 넣기</button></div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {groups.map((g) => (
        <section key={g.dept} className="group" aria-labelledby={`g-${g.dept}`}>
          <h2 id={`g-${g.dept}`}>{g.dept} <span className="muted mono">{g.list.length}</span></h2>
          <ul className="people">
            {g.list.map((p) => (
              <li key={p.id} className="person">
                <div className="person__who">
                  <span className="strong">{p.name}</span>
                  <span className="muted">{p.dept === "배우" ? (p.character ? `${p.character} 역` : "배우") : p.role}</span>
                </div>
                {p.phone ? <a className="person__phone mono" href={`tel:${p.phone.replace(/\D/g, "")}`}><Icon name="phone" size={18} /> {p.phone}</a> : <span className="muted">번호 없음</span>}
                <div className="rights" role="group" aria-label={`${p.name} 개인용 링크 권한`}>
                  <button type="button" className="right" aria-pressed={p.can_script ?? true} onClick={() => right(p, "can_script")}>대본</button>
                  <button type="button" className="right" aria-pressed={p.can_board ?? true} onClick={() => right(p, "can_board")}>콘티</button>
                </div>
                <div className="person__tools">
                  {p.phone && <button className="iconbtn" aria-label={`${p.name} 번호 복사`} onClick={() => copyText(p.phone!, "번호를 복사했어요")}><Icon name="copy" size={18} /></button>}
                  <button className="iconbtn" aria-label={`${p.name} 고치기`} onClick={() => { setEditId(p.id); setOpen(true); setPaste(false); setForm({ name: p.name, dept: p.dept, role: p.role || "", phone: p.phone || "", email: p.email || "", character: p.character || "" }); window.scrollTo({ top: 0, behavior: "smooth" }); }}><Icon name="edit" size={18} /></button>
                  <Confirm label={`${p.name} 지우기`} onYes={() => people.remove(p.id).catch(() => toast("지우지 못했어요."))} />
                </div>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
