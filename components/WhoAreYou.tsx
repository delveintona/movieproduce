"use client";
import { useState } from "react";
import type { Viewer } from "@/lib/viewer";

/** First visit on a link: just the name. It goes on the script and storyboard watermarks. */
export function WhoAreYou({ title, body, onDone }: { title: string; body: string; onDone: (v: Viewer) => void }) {
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) return setErr("이름을 두 글자 이상 적어 주세요.");
    onDone({ name: name.trim(), dept: "" });
  };
  return (
    <main className="page">
      <form className="card who" onSubmit={submit} aria-labelledby="who-t">
        <h1 id="who-t">{title}</h1>
        <p className="muted">{body}</p>
        <label className="field"><span className="field__label">이름</span>
          <input className="input" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} placeholder="실명" autoComplete="name" maxLength={20} autoFocus />
        </label>
        {err && <p className="cmd__err" role="alert">{err}</p>}
        <button className="btn btn--primary" type="submit">들어가기</button>
        <p className="muted small">대본과 콘티에는 적은 이름이 워터마크로 찍혀요. 이 휴대폰은 다음부터 바로 들어가요.</p>
      </form>
    </main>
  );
}
