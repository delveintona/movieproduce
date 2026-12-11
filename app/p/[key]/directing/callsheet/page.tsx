"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useProject, useRows } from "@/lib/data";
import type { ShootDay } from "@/lib/types";
import { DEFAULT_RULES, koDate, sunTimes, today } from "@/lib/schedule";
import { Empty, ErrorBox, Skeleton, toast } from "@/components/ui";
import { Icon } from "@/components/Icon";

export default function CallSheets() {
  const { base } = useProject();
  const router = useRouter();
  const days = useRows<ShootDay>("shoot_days", [{ col: "day_no" }]);
  const [busy, setBusy] = useState(false);

  const create = async () => {
    setBusy(true);
    try {
      const n = days.rows.reduce((m, d) => Math.max(m, d.day_no), 0) + 1;
      const prev = days.rows[days.rows.length - 1];
      const [row] = await days.insert({
        day_no: n, date: today(), status: "초안",
        data: {
          call_time: "07:00", shoot_start: "08:00", sunrise: sunTimes(today()).rise, sunset: sunTimes(today()).set, meals: { b: "현장제공", l: "", d: "" }, scene_ids: [], rows: [], cast: [],
          staff_ids: prev?.data?.staff_ids, assembly: prev?.data?.assembly, place_info: prev?.data?.place_info,
          rules: prev?.data?.rules || DEFAULT_RULES,
          notice: "",
        },
      } as any);
      router.push(`${base}/directing/callsheet/${row.id}`);
    } catch {
      toast("만들지 못했어요. 다시 시도해 주세요.");
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <div className="page__head page__head--row" data-tour="head">
        <div>
          <h1>일일촬영계획표</h1>
          <p className="muted">씬만 고르면 시간표, 배우 콜타임, 스태프 명단이 초안으로 채워져요.</p>
        </div>
        <button className="btn btn--primary" onClick={create} disabled={busy}><Icon name="plus" size={18} /> 새 일촬표</button>
      </div>

      {days.status === "loading" && <Skeleton />}
      {days.status === "error" && <ErrorBox retry={days.reload} />}
      {days.status === "ok" && days.rows.length === 0 && (
        <Empty title="아직 일촬표가 없어요" body="먼저 컷 체크 탭에서 씬과 컷을 넣어 두면, 일촬표에서 고르기만 하면 됩니다. 바로 만들어도 괜찮아요.">
          <button className="btn btn--primary" onClick={create} disabled={busy}>첫 일촬표 만들기</button>
          <a className="btn" href={`${base}/directing/cuts`}>씬·컷 먼저 넣기</a>
        </Empty>
      )}
      {days.status === "ok" && days.rows.length > 0 && (
        <ul className="daylist">
          {days.rows.map((d) => {
            const scenes = (d.data?.rows || []).filter((r) => r.type === "scene").map((r) => r.scene_no);
            return (
              <li key={d.id}>
                <a className="dayrow" href={`${base}/directing/callsheet/${d.id}`}>
                  <span className="dayrow__no mono">{d.day_no}회차</span>
                  <span className="dayrow__date">{koDate(d.date)}</span>
                  <span className="dayrow__scenes muted">{scenes.length ? `S# ${scenes.join(", ")}` : "씬 미정"}</span>
                  <span className={`tag ${d.status === "확정" ? "tag--ok" : "tag--draft"}`}>{d.status}</span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
