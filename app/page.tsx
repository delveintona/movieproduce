"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { publicClient } from "@/lib/supabase";
import { forgetProject, readRecent, rememberProject, type Recent } from "@/lib/local";
import { Icon } from "@/components/Icon";
import { Field } from "@/components/ui";

export default function Home() {
  const router = useRouter();
  const [recent, setRecent] = useState<Recent[] | null>(null);
  const [name, setName] = useState("");
  const [director, setDirector] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");

  useEffect(() => { setRecent(readRecent()); }, []);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setErr("작품 이름을 적어 주세요.");
    setBusy(true); setErr("");
    const { data, error } = await publicClient().rpc("create_project", { p_name: name.trim(), p_director: director.trim() || null });
    setBusy(false);
    if (error || !data) return setErr("만들지 못했어요. 잠시 뒤 다시 시도해 주세요.");
    rememberProject(data.access_key, data.name);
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
      <header className="home__bar">
        <span className="wordmark">무비프로듀스</span>
      </header>

      <section className="home__intro">
        <h1>오늘 찍을 것, 한 장에.</h1>
        <p className="lead">일촬표, 컷 체크, 연락처, 로케이션, 일정. 작품마다 따로 보관하고 링크 하나로 팀과 나눕니다.</p>
      </section>

      <div className="home__grid">
        <section className="home__col" aria-labelledby="h-recent">
          <h2 id="h-recent">내 작품</h2>
          {recent === null ? null : recent.length === 0 ? (
            <p className="muted">아직 연 작품이 없어요. 오른쪽에서 새로 만들거나, 팀에게 받은 링크로 들어가세요.</p>
          ) : (
            <ul className="recent">
              {recent.map((r) => (
                <li key={r.key}>
                  <a href={`/p/${r.key}`} className="recent__item">
                    <Icon name="clapper" />
                    <span>{r.name}</span>
                  </a>
                  <button className="iconbtn" aria-label={`${r.name} 목록에서 빼기`} onClick={() => { forgetProject(r.key); setRecent(readRecent()); }}>
                    <Icon name="close" size={16} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="home__col" aria-labelledby="h-new">
          <h2 id="h-new">새 작품 만들기</h2>
          <form onSubmit={create} className="stack">
            <Field label="작품 이름"><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="예: 늪에 비친 새" /></Field>
            <Field label="감독 (선택)"><input className="input" value={director} onChange={(e) => setDirector(e.target.value)} placeholder="이름" /></Field>
            <button className="btn btn--primary" disabled={busy}>{busy ? "만드는 중" : "작품 만들기"}</button>
          </form>

          <h2 className="mt-xl">링크로 들어가기</h2>
          <form onSubmit={join} className="row-form">
            <input className="input" value={link} onChange={(e) => setLink(e.target.value)} placeholder="팀에게 받은 링크" aria-label="팀에게 받은 링크" />
            <button className="btn">열기</button>
          </form>
          {err && <p className="form-error" role="alert">{err}</p>}
        </section>
      </div>
    </main>
  );
}
