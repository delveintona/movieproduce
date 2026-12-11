"use client";
import { useParams } from "next/navigation";
import { useProject } from "@/lib/data";

const NAMES: Record<string, { name: string; body: string }> = {
  camera: { name: "촬영팀", body: "실제 카메라 메뉴와 같은 화면에서 해상도, 프레임, 셔터, ISO, 화이트밸런스를 미리 맞춰 보는 공간이 여기에 들어옵니다." },
  production: { name: "제작팀", body: "예산, 차량 배차, 식사, 섭외 진행을 정리하는 공간이 여기에 들어옵니다." },
};

export default function Upcoming() {
  const { team } = useParams<{ team: string }>();
  const { base } = useProject();
  const t = NAMES[team] || { name: "이 팀", body: "아직 없는 공간이에요." };
  return (
    <main className="page">
      <div className="empty">
        <h3>{t.name} 공간은 준비 중이에요</h3>
        <p>{t.body} 지금은 연출팀 화면부터 쓸 수 있어요.</p>
        <div className="empty__actions"><a className="btn btn--primary" href={`${base}/directing`}>연출팀으로 가기</a><a className="btn" href={base}>팀 고르기</a></div>
      </div>
    </main>
  );
}
