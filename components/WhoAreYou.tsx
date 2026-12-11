"use client";
import { useState } from "react";
import { JOBS, type Viewer } from "@/lib/viewer";

/** First visit on a link: job and name. The name is what the script and storyboard watermarks carry. */
export function WhoAreYou({ title, body, jobs = JOBS, onDone }: { title: string; body: string; jobs?: typeof JOBS; onDone: (v: Viewer) => void }) {
  const [dept, setDept] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState("");
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dept) return setErr("직무를 골라 주세요.");
    if (name.trim().length < 2) return setErr("이름을 두 글자 이상 적어 주세요.");
    onDone({ name: name.trim(), dept });
  };
  return (
    <main className="page">
      <form className="card who" onSubmit={submit} aria-labelledby="who-t">
        <h1 id="who-t">{title}</h1>
        <p className="muted">{body}</p>
        <fieldset className="who__jobs">
          <legend className="field__label">직무</legend>
          <div className="who__grid">
            {jobs.map((j) => (
              <label key={j.dept} className="who__job">
                <input type="radio" name="dept" value={j.dept} checked={dept === j.dept} onChange={() => { setDept(j.dept); setErr(""); }} />
                <span>{j.label}</span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="field"><span className="field__label">이름</span>
          <input className="input" value={name} onChange={(e) => { setName(e.target.value); setErr(""); }} placeholder="실명" autoComplete="name" maxLength={20} />
        </label>
        {err && <p className="cmd__err" role="alert">{err}</p>}
        <button className="btn btn--primary" type="submit">들어가기</button>
        <p className="muted small">대본과 콘티에는 적은 이름이 워터마크로 찍혀요. 이 휴대폰은 다음부터 바로 들어가요.</p>
      </form>
    </main>
  );
}
