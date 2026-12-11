"use client";
import { useMemo, useState } from "react";
import { useProject, useRows } from "@/lib/data";
import type { Brief, Cut, Location, Person, Scene, ShootDay } from "@/lib/types";
import { copyText, Drawer, Field, toast } from "@/components/ui";
import { Icon } from "@/components/Icon";
import { shortDate } from "@/lib/schedule";

type F = { k: string; label: string; ph: string; wide?: boolean; long?: boolean };
/** What a crew needs on one page: the film, the kit, and safety. Everything else is read from the other tabs. */
const GROUPS: { title: string; fields: F[] }[] = [
  { title: "작품", fields: [
    { k: "genre", label: "장르", ph: "드라마, 스릴러" },
    { k: "runtime", label: "러닝타임", ph: "20분 내외" },
    { k: "format", label: "형식", ph: "단편 극영화, 영화제 출품" },
    { k: "logline", label: "한 줄 줄거리", ph: "이사 전날 밤, 두 자매가 오래된 비밀을 꺼낸다", wide: true },
  ] },
  { title: "카메라", fields: [
    { k: "camera", label: "카메라", ph: "Sony FX6 2대 (A캠, B캠)" },
    { k: "lenses", label: "렌즈", ph: "단렌즈 24·35·50·85mm" },
    { k: "resolution", label: "해상도·감마", ph: "4K UHD, S-Log3" },
    { k: "fps", label: "프레임", ph: "23.976fps, 슬로우는 59.94" },
    { k: "aspect", label: "화면비", ph: "2.39:1" },
    { k: "codec", label: "코덱", ph: "XAVC-I 4:2:2 10bit" },
    { k: "media", label: "메모리·백업", ph: "CFexpress 4장, 매일 SSD 두 곳에 백업" },
    { k: "monitor", label: "모니터", ph: "감독 모니터 7인치, 무선 송출" },
  ] },
  { title: "조명·그립", fields: [
    { k: "lighting", label: "조명", ph: "600d 1대, 300x 2대, 튜브 4개" },
    { k: "grip", label: "그립·특수장비", ph: "짐벌, 슬라이더, 달리" },
    { k: "power", label: "전원", ph: "현장 전원, 대용량 배터리 4개" },
  ] },
  { title: "사운드", fields: [
    { k: "recorder", label: "녹음기", ph: "Zoom F6" },
    { k: "mics", label: "마이크", ph: "붐 1, 무선 핀마이크 2" },
  ] },
  { title: "현장 안전", fields: [
    { k: "hospital", label: "가까운 응급실", ph: "○○병원 응급실, 촬영지에서 차로 10분" },
    { k: "emergency", label: "비상 연락", ph: "제작부장 010-0000-0000" },
    { k: "insurance", label: "보험", ph: "단기 촬영보험 가입" },
  ] },
  { title: "전달 사항", fields: [
    { k: "note", label: "전달 사항", ph: "현장 금연, 쓰레기는 각자 챙겨 가기", wide: true, long: true },
  ] },
];

const nf = (n: number) => n.toLocaleString("ko-KR");

export default function Summary() {
  const { project, base, patch } = useProject();
  const days = useRows<ShootDay>("shoot_days", [{ col: "day_no" }]);
  const people = useRows<Person>("people", [{ col: "sort" }, { col: "created_at" }]);
  const locs = useRows<Location>("locations", [{ col: "created_at" }]);
  const scenes = useRows<Scene>("scenes", [{ col: "sort" }, { col: "created_at" }]);
  const cuts = useRows<Cut>("cuts", [{ col: "sort" }, { col: "cut_no" }]);
  const brief: Brief = project.brief || {};
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState<Brief>(brief);
  const [busy, setBusy] = useState(false);

  const s = useMemo(() => {
    const dated = days.rows.map((d) => d.date).filter(Boolean).sort() as string[];
    const cast = people.rows.filter((p) => p.dept === "배우");
    const crew = people.rows.filter((p) => p.dept !== "배우");
    const byDept = new Map<string, number>();
    for (const p of crew) byDept.set(p.dept, (byDept.get(p.dept) || 0) + 1);
    const leads = crew.filter((p) => p.role).slice(0, 10);
    const ok = cuts.rows.filter((c) => c.status === "OK").length;
    return { dated, cast, crew, byDept, leads, ok, fixed: locs.rows.filter((l) => l.status === "확정").length };
  }, [days.rows, people.rows, cuts.rows, locs.rows]);

  const period = s.dated.length ? (s.dated[0] === s.dated[s.dated.length - 1] ? shortDate(s.dated[0]) : `${shortDate(s.dated[0])} ~ ${shortDate(s.dated[s.dated.length - 1])}`) : "날짜 미정";
  const v = (k: string) => (brief[k] || "").trim();

  const edit = () => { setForm(brief); setOpen(true); };
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const clean: Brief = {};
    for (const [k, x] of Object.entries(form)) if (x && x.trim()) clean[k] = x.trim();
    const ok = await patch({ brief: clean });
    setBusy(false);
    if (!ok) return toast("저장하지 못했어요. 다시 시도해 주세요.");
    setOpen(false); toast("한장요약을 저장했어요.");
  };

  const copy = () => {
    const L = [`[${project.name}] 촬영 한장요약`, ""];
    if (project.director || project.producer) L.push([project.director && `연출 ${project.director}`, project.producer && `제작 ${project.producer}`].filter(Boolean).join(", "));
    L.push(`촬영 ${days.rows.length}회차, ${period}`, `스태프 ${s.crew.length}명, 배우 ${s.cast.length}명, 로케 ${locs.rows.length}곳, 씬 ${scenes.rows.length}개, 컷 ${cuts.rows.length}개`);
    for (const g of GROUPS) {
      const lines = g.fields.filter((f) => v(f.k)).map((f) => `${f.label}: ${v(f.k)}`);
      if (lines.length) L.push("", `■ ${g.title}`, ...lines);
    }
    if (days.rows.length) {
      L.push("", "■ 회차");
      for (const d of days.rows) L.push(`${d.day_no}회차 ${d.date ? shortDate(d.date) : "날짜 미정"}${d.data?.call_time ? ` 콜 ${d.data.call_time}` : ""}${d.data?.assembly ? ` ${d.data.assembly.replace(/^\d+회차:\s*/, "")}` : ""}`);
    }
    copyText(L.join("\n"), "한장요약을 복사했어요. 단톡방에 붙여 넣으면 돼요.");
  };

  const Val = ({ k }: { k: string }) => (v(k) ? <dd>{v(k)}</dd> : <dd className="os__blank">비어 있음</dd>);

  return (
    <main className="page page--wide">
      <div className="page__head page__head--row os__top">
        <div>
          <a className="backlink" href={`${base}/directing/callsheet`}><Icon name="back" size={18} /> 연출팀</a>
          <h1>촬영 한장요약</h1>
          <p className="muted">작품, 장비, 규모, 일정을 한 장에. 회차·인원·로케는 다른 탭에서 자동으로 채워져요.</p>
        </div>
        <div className="btnrow">
          <button className="btn" onClick={copy}><Icon name="copy" size={18} /> 복사</button>
          <button className="btn" onClick={() => print()}><Icon name="print" size={18} /> 인쇄</button>
          <button className="btn btn--primary" onClick={edit}><Icon name="edit" size={18} /> 내용 고치기</button>
        </div>
      </div>

      <article className="os" aria-label={`${project.name} 촬영 한장요약`}>
        <header className="os__head">
          <h2>&lt;{project.name}&gt;</h2>
          <p>{[v("genre"), v("runtime"), v("format")].filter(Boolean).join(", ") || "장르와 러닝타임을 적어 주세요"}</p>
          {v("logline") && <p className="os__logline">{v("logline")}</p>}
          {(project.director || project.producer) && <p className="muted">{[project.director && `연출 ${project.director}`, project.producer && `제작 ${project.producer}`].filter(Boolean).join("   ")}</p>}
        </header>

        <section className="os__scale" aria-label="규모">
          <div><span>촬영</span><strong>{days.rows.length}<small>회차</small></strong><em>{period}</em></div>
          <div><span>스태프</span><strong>{nf(s.crew.length)}<small>명</small></strong><em>{[...s.byDept].map(([d, n]) => `${d} ${n}`).join(", ") || "연락처에서 넣기"}</em></div>
          <div><span>배우</span><strong>{nf(s.cast.length)}<small>명</small></strong><em>{s.cast.slice(0, 4).map((p) => p.character ? `${p.name}(${p.character})` : p.name).join(", ") || "연락처에서 넣기"}</em></div>
          <div><span>로케</span><strong>{locs.rows.length}<small>곳</small></strong><em>확정 {s.fixed}곳</em></div>
          <div><span>씬·컷</span><strong>{scenes.rows.length}<small>씬</small> {cuts.rows.length}<small>컷</small></strong><em>OK {s.ok}컷{cuts.rows.length ? `, ${Math.round((s.ok / cuts.rows.length) * 100)}%` : ""}</em></div>
        </section>

        <div className="os__grid">
          {GROUPS.slice(1, 5).map((g) => (
            <section key={g.title} className="os__block">
              <h3>{g.title}</h3>
              <dl>{g.fields.map((f) => <div key={f.k}><dt>{f.label}</dt><Val k={f.k} /></div>)}</dl>
            </section>
          ))}

          <section className="os__block">
            <h3>주요 스태프</h3>
            {s.leads.length ? <dl>{s.leads.map((p) => <div key={p.id}><dt>{p.role}</dt><dd>{p.name}{p.phone ? <span className="mono muted"> {p.phone}</span> : null}</dd></div>)}</dl>
              : <p className="os__blank">연락처에 역할을 적으면 여기에 나와요</p>}
          </section>

          <section className="os__block os__block--wide">
            <h3>회차</h3>
            {days.rows.length ? (
              <table className="os__days">
                <thead><tr><th>회차</th><th>날짜</th><th>콜</th><th>장소</th></tr></thead>
                <tbody>{days.rows.map((d) => (
                  <tr key={d.id}><td>{d.day_no}회차</td><td>{d.date ? shortDate(d.date) : "미정"}</td><td className="mono">{d.data?.call_time || "—"}</td><td>{(d.data?.assembly || d.data?.place_info || "").replace(/^\d+회차:\s*/, "") || "—"}</td></tr>
                ))}</tbody>
              </table>
            ) : <p className="os__blank">일촬표를 만들면 여기에 나와요</p>}
          </section>

          <section className="os__block os__block--wide">
            <h3>로케</h3>
            {locs.rows.length ? <dl>{locs.rows.map((l) => <div key={l.id}><dt>{l.name}</dt><dd>{l.address || "주소 없음"} <span className="muted">{l.status}</span></dd></div>)}</dl>
              : <p className="os__blank">로케이션 탭에서 넣으면 여기에 나와요</p>}
          </section>

          {GROUPS.slice(5).map((g) => (
            <section key={g.title} className="os__block os__block--wide">
              <h3>{g.title}</h3>
              {v("note") ? <p className="os__note">{v("note")}</p> : <p className="os__blank">비어 있음</p>}
            </section>
          ))}
        </div>
      </article>

      <Drawer open={open} title="한장요약 고치기" onClose={() => setOpen(false)}>
        <form onSubmit={save} className="grid-form">
          {GROUPS.map((g) => (
            <fieldset key={g.title} className="os__fs field--wide">
              <legend>{g.title}</legend>
              <div className="grid-form">
                {g.fields.map((f) => (
                  <Field key={f.k} label={f.label} wide={f.wide}>
                    {f.long
                      ? <textarea className="input textarea" rows={3} value={form[f.k] || ""} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} placeholder={`예: ${f.ph}`} />
                      : <input className="input" value={form[f.k] || ""} onChange={(e) => setForm({ ...form, [f.k]: e.target.value })} placeholder={`예: ${f.ph}`} />}
                  </Field>
                ))}
              </div>
            </fieldset>
          ))}
          <div className="field--wide btnrow"><button className="btn btn--primary" disabled={busy}>{busy ? "저장하는 중" : "저장"}</button></div>
        </form>
      </Drawer>
    </main>
  );
}
