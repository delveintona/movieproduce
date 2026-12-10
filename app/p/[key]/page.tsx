"use client";
import { useEffect, useState } from "react";
import { useProject, useRows } from "@/lib/data";
import { toast } from "@/components/ui";
import type { ShootDay } from "@/lib/types";
import { Icon } from "@/components/Icon";
import { shortDate, today } from "@/lib/schedule";

const TEAMS = [
  { slug: "directing", name: "연출팀", icon: "clapper", tint: "--p-thu", body: "일촬표, 컷 체크, 연락처, 로케이션, 일정", ready: true },
  { slug: "camera", name: "촬영팀", icon: "camera", tint: "--p-fri", body: "카메라 메뉴를 그대로 옮겨 놓고 세팅을 미리 연습", ready: false },
  { slug: "production", name: "제작팀", icon: "clipboard", tint: "--p-tue", body: "예산, 차량, 식사, 섭외 정리", ready: false },
];

export default function Teams() {
  const { project, base } = useProject();
  const days = useRows<ShootDay>("shoot_days", [{ col: "date" }]);
  const next = days.rows.find((d) => d.date && d.date >= today());

  return (
    <main className="page">
      <div className="page__head">
        <h1>{project.name}</h1>
        <p className="muted">
          {next ? <>다음 촬영은 <span className="mono">{shortDate(next.date)}</span>, {next.day_no}회차예요.</> : "어느 팀으로 들어갈까요?"}
        </p>
      </div>
      <ul className="teams">
        {TEAMS.map((t) => (
          <li key={t.slug}>
            <a className="team" href={`${base}/${t.slug}`} style={{ ["--t" as any]: `var(${t.tint})` }}>
              <span className="team__icon"><Icon name={t.icon} size={28} /></span>
              <span className="team__name">{t.name}</span>
              <span className="team__body">{t.body}</span>
              {!t.ready && <span className="tag">준비 중</span>}
            </a>
          </li>
        ))}
      </ul>
      <PasswordBox />
    </main>
  );
}

/** Sets the password people type on the home screen. Only someone already inside can change it. */
function PasswordBox() {
  const { db } = useProject();
  const [has, setHas] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { db.rpc("project_has_password").then(({ data }) => setHas(!!data)); }, [db]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pw.length < 4) return toast("비밀번호는 4자 이상으로 정해 주세요.");
    setBusy(true);
    const { data, error } = await db.rpc("set_project_password", { p_password: pw });
    setBusy(false);
    if (error || !data) return toast("저장하지 못했어요.");
    setHas(true); setOpen(false); setPw("");
    toast("비밀번호를 정했어요. 첫 화면에서 이 비밀번호로 들어올 수 있어요.");
  };

  if (has === null) return null;
  return (
    <section className={`pwbox${has ? "" : " pwbox--warn"}`} aria-labelledby="h-pw">
      <div className="pwbox__text">
        <h2 id="h-pw">작품 비밀번호</h2>
        <p className="muted">{has ? "첫 화면의 작품 카드에서 이 비밀번호로 들어와요. 링크로 들어오면 비밀번호 없이 열려요." : "아직 비밀번호가 없어요. 정해 두면 팀원이 첫 화면에서 작품을 눌러 바로 들어올 수 있어요."}</p>
      </div>
      {open ? (
        <form className="row-form pwbox__form" onSubmit={save}>
          <label className="sr-only" htmlFor="newpw">새 비밀번호</label>
          <input id="newpw" className="input" type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="4자 이상" autoFocus />
          <button className="btn btn--primary" disabled={busy}>{busy ? "저장 중" : "저장"}</button>
          <button type="button" className="btn btn--quiet" onClick={() => setOpen(false)}>취소</button>
        </form>
      ) : (
        <button className="btn" onClick={() => setOpen(true)}>{has ? "비밀번호 바꾸기" : "비밀번호 정하기"}</button>
      )}
    </section>
  );
}
