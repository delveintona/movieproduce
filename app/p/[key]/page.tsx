"use client";
import { useProject, useRows } from "@/lib/data";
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
    </main>
  );
}
