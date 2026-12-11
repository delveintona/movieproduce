"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { publicClient } from "@/lib/supabase";
import { forgetProject, readRecent, rememberProject, type Recent } from "@/lib/local";
import { Icon } from "@/components/Icon";
import { Field } from "@/components/ui";
import { startTour, Tour } from "@/components/Tour";
import { InstallHint } from "@/components/InstallHint";
import { Logo } from "@/components/Logo";

type Listed = { id: string; name: string; director: string | null; has_password: boolean; created_at: string };

export default function Home() {
  const router = useRouter();
  const [list, setList] = useState<Listed[] | null>(null);
  const [loadErr, setLoadErr] = useState(false);
  const [recent, setRecent] = useState<Recent[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const [pw, setPw] = useState("");
  const [pwErr, setPwErr] = useState("");
  const [entering, setEntering] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [name, setName] = useState("");
  const [director, setDirector] = useState("");
  const [newPw, setNewPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");

  const load = async () => {
    setLoadErr(false);
    const { data, error } = await publicClient().rpc("list_projects");
    if (error) { setLoadErr(true); setList([]); return; }
    setList((data || []) as Listed[]);
  };
  useEffect(() => { setRecent(readRecent()); load(); }, []);
  const startHomeTour = () => { setShowNew(false); const r = readRecent()[0]; startTour("home", r ? `/p/${r.key}` : undefined); };

  /** This device has been inside before: the key it kept opens the door, no password. */
  const savedKey = (p: Listed) => recent.find((r) => r.id === p.id)?.key || recent.find((r) => !r.id && r.name === p.name)?.key;
  const sorted = (list || []).slice().sort((a, b) => Number(!!savedKey(b)) - Number(!!savedKey(a)));

  const enter = async (e: React.FormEvent, p: Listed) => {
    e.preventDefault();
    if (!pw) return setPwErr("비밀번호를 적어 주세요.");
    setEntering(true); setPwErr("");
    const { data, error } = await publicClient().rpc("enter_project", { p_id: p.id, p_password: pw });
    setEntering(false);
    if (error) return setPwErr("들어가지 못했어요. 잠시 뒤 다시 해 주세요.");
    if (!data) return setPwErr("비밀번호가 맞지 않아요.");
    rememberProject(data as string, p.name, p.id);
    router.push(`/p/${data}`);
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("작품 이름을 적어 주세요.");
    if (newPw.length < 4) return setErr("비밀번호는 4자 이상으로 정해 주세요.");
    setBusy(true); setErr("");
    const { data, error } = await publicClient().rpc("create_project", { p_name: name.trim(), p_director: director.trim() || null, p_password: newPw });
    setBusy(false);
    if (error || !data) return setErr("만들지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    rememberProject(data.access_key, data.name, data.id);
    router.push(`/p/${data.access_key}`);
  };

  const join = (e: React.FormEvent) => {
    e.preventDefault();
    const m = /([a-f0-9]{24})/.exec(link.trim());
    if (!m) return setErr("받은 링크를 그대로 붙여 넣어 주세요.");
    router.push(`/p/${m[1]}`);
  };

  return (
    <main className="home">
      <Tour />
      <header className="home__bar">
        <Logo />
        <span className="home__acts">
          <button className="btn btn--sm btn--quiet" onClick={startHomeTour}><Icon name="wand" size={18} /> 사용법</button>
          <button className="btn btn--sm" data-tour="new" onClick={() => setShowNew((v) => !v)} aria-expanded={showNew}><Icon name="plus" size={18} /> 새 작품</button>
        </span>
      </header>

      <InstallHint />
      <section className="home__intro" data-tour="list">
        <h1>제작 중인 작품</h1>
        <p className="lead">내 작품을 눌러 비밀번호를 넣으면 들어가요. 한 번 들어간 휴대폰과 컴퓨터는 다음부터 바로 열려요.</p>
      </section>

      {showNew && (
        <section className="newproj" aria-labelledby="h-new">
          <h2 id="h-new">새 작품 만들기</h2>
          <form onSubmit={create} className="newproj__form">
            <Field label="작품 이름"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="작품명" autoFocus /></Field>
            <Field label="감독"><input className="input" value={director} onChange={(e) => setDirector(e.target.value)} placeholder="감독 이름" /></Field>
            <Field label="비밀번호" hint="팀원이 첫 화면에서 들어올 때 써요. 4자 이상"><input className="input" type="password" autoComplete="new-password" value={newPw} onChange={(e) => setNewPw(e.target.value)} /></Field>
            <div className="newproj__actions">
              <button className="btn btn--primary" disabled={busy}>{busy ? "만드는 중" : "작품 만들기"}</button>
              <button type="button" className="btn btn--quiet" onClick={() => { setShowNew(false); setErr(""); }}>닫기</button>
            </div>
          </form>
          {err && <p className="form-error" role="alert">{err}</p>}
        </section>
      )}

      {list === null ? (
        <ul className="projgrid" aria-busy="true">{[0, 1, 2].map((i) => <li key={i} className="projcard projcard--ghost" />)}</ul>
      ) : loadErr ? (
        <div className="empty"><h3>작품 목록을 불러오지 못했어요</h3><p>인터넷 연결을 확인해 주세요.</p><div className="empty__actions"><button className="btn" onClick={load}>다시 불러오기</button></div></div>
      ) : sorted.length === 0 ? (
        <div className="empty"><h3>아직 작품이 없어요</h3><p>위의 새 작품을 눌러 첫 작품을 만들어 주세요.</p></div>
      ) : (
        <ul className="projgrid">
          {sorted.map((p) => {
            const key = savedKey(p);
            const open = openId === p.id;
            return (
              <li key={p.id} className={`projcard${open ? " is-open" : ""}${key ? " is-saved" : ""}`}>
                {key ? (
                  <a className="projcard__main" href={`/p/${key}`}>
                    <span className="projcard__icon"><Icon name="clapper" size={22} /></span>
                    <span className="projcard__name">{p.name}</span>
                    <span className="projcard__dir">{p.director ? `감독 ${p.director}` : "감독 미정"}</span>
                    <span className="projcard__go">바로 들어가기</span>
                  </a>
                ) : (
                  <button className="projcard__main" aria-expanded={open} onClick={() => { setOpenId(open ? null : p.id); setPw(""); setPwErr(""); }}>
                    <span className="projcard__icon"><Icon name="clapper" size={22} /></span>
                    <span className="projcard__name">{p.name}</span>
                    <span className="projcard__dir">{p.director ? `감독 ${p.director}` : "감독 미정"}</span>
                    <span className="projcard__go">{open ? "닫기" : "비밀번호로 들어가기"}</span>
                  </button>
                )}
                {open && !key && (
                  p.has_password ? (
                    <form className="projcard__pw" onSubmit={(e) => enter(e, p)}>
                      <label className="sr-only" htmlFor={`pw-${p.id}`}>{p.name} 비밀번호</label>
                      <input id={`pw-${p.id}`} className="input" type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="비밀번호" autoFocus />
                      <button className="btn btn--primary" disabled={entering}>{entering ? "확인 중" : "들어가기"}</button>
                      {pwErr && <p className="form-error projcard__err" role="alert">{pwErr}</p>}
                    </form>
                  ) : (
                    <p className="projcard__note">비밀번호가 아직 없는 작품이에요. 팀에게 받은 링크로 한 번 들어간 뒤, 작품 첫 화면에서 비밀번호를 정해 주세요.</p>
                  )
                )}
                {key && (
                  <button className="projcard__forget" onClick={() => { forgetProject(key); setRecent(readRecent()); }}>이 기기에서 잊기</button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <section className="home__link" aria-labelledby="h-link" data-tour="link">
        <h2 id="h-link">링크로 들어가기</h2>
        <form onSubmit={join} className="row-form">
          <input className="input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="팀에게 받은 링크" aria-label="팀에게 받은 링크" />
          <button className="btn">열기</button>
        </form>
        {err && !showNew && <p className="form-error" role="alert">{err}</p>}
      </section>
    </main>
  );
}
