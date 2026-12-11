"use client";
import { useCallback, useEffect, useLayoutEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";

/** One stop of the walk-through. `path` is relative to the project (e.g. "/directing/schedule"); home steps have none. */
export type Step = { path?: string; target: string; title: string; body: string };

const STORE = "mp.tour";
type Saved = { name: "home" | "project"; i: number; base?: string };

export const HOME_STEPS: Step[] = [
  { target: "[data-tour=new]", title: "새 작품 만들기", body: "작품 이름과 비밀번호만 넣으면 작품 하나가 생겨요. 작품마다 자료가 따로 저장돼요." },
  { target: "[data-tour=list]", title: "내 작품", body: "만든 작품이 여기 쌓여요. 비밀번호로 한 번 들어가면 이 기기에서는 다음부터 바로 열려요." },
  { target: "[data-tour=link]", title: "링크로 들어가기", body: "팀원에게 받은 링크를 붙여 넣어도 들어갈 수 있어요. 작품 안에서는 위쪽 사용법 버튼으로 기능을 하나씩 볼 수 있어요." },
];

export const PROJECT_STEPS: Step[] = [
  { path: "/directing/callsheet", target: "[data-tour=share]", title: "링크 두 개", body: "연출·제작 링크는 모든 걸 보고 고칠 수 있어요. 개인용 링크는 배우와 스태프에게 보내요. 이름만 적으면 자기 일정, 로케, 소품, 대본만 보여요." },
  { path: "/directing/callsheet", target: "[data-tour=tabs]", title: "메뉴", body: "일촬표, 컷 체크, 연락처, 로케이션, 일정, 대본·콘티로 나뉘어 있어요. 하나씩 같이 볼게요." },
  { path: "/directing/callsheet", target: "[data-tour=ai]", title: "말로 시키기", body: "\"내일 3시 촬영팀 회의 잡아줘\"처럼 적거나, \"1회차 콜타임 몇 시야?\"처럼 물어보세요. 넣기 전에 한 번 보여 주고, 물어본 답은 입력칸 위에 메모로 떠요." },
  { path: "/directing/callsheet", target: "[data-tour=head]", title: "일촬표", body: "회차마다 콜타임, 집합 장소, 시간표, 배우 콜을 정리해요. 다 쓰면 단톡방 공지 복사, 내 캘린더에 넣기, PDF 인쇄를 한 번에 할 수 있어요." },
  { path: "/directing/cuts", target: "[data-tour=head]", title: "컷 체크", body: "대본을 붙여 넣으면 AI가 씬과 컷으로 나눠요. 촬영장에서는 OK, KEEP, NG만 누르면 돼요." },
  { path: "/directing/contacts", target: "[data-tour=head]", title: "연락처", body: "단톡방 스태프 명단을 통째로 붙여 넣으면 이름, 부서, 번호로 나눠 들어가요. 번호 옆 복사 버튼으로 바로 보낼 수 있어요." },
  { path: "/directing/contacts", target: ".people .rights", title: "대본·콘티 권한", body: "이름 옆 대본, 콘티를 눌러 개인용 링크에서 누가 볼 수 있는지 정해요. 열면 그 사람 이름이 워터마크로 찍혀요." },
  { path: "/directing/locations", target: "[data-tour=head]", title: "로케이션", body: "주소를 넣으면 근처 주차장을 찾아 줘요. 로케 공유를 누르면 주소, 지도, 주차 정보가 한 번에 복사돼요." },
  { path: "/directing/schedule", target: "[data-tour=cal]", title: "일정", body: "일정 복사로 카톡방에 바로 붙여 넣고, 내 캘린더에 넣기로 휴대폰 캘린더에 옮겨요." },
  { path: "/directing/files", target: "[data-tour=drop]", title: "대본·콘티", body: "여기 올린 파일은 앱 안에서만 열리고, 보는 사람 이름이 페이지마다 찍혀요. 끝! 언제든 위의 사용법 버튼으로 다시 볼 수 있어요." },
];

export function startTour(name: "home" | "project", base?: string) {
  sessionStorage.setItem(STORE, JSON.stringify({ name, i: 0, base } satisfies Saved));
  window.dispatchEvent(new Event("mp-tour"));
}

/**
 * Dims the page except the part being explained, says what it does, and walks to the next page when a step needs it.
 * Mounted on the home page and inside every project page; the current step lives in sessionStorage so it survives page loads.
 */
export function Tour({ base }: { base?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const [saved, setSaved] = useState<Saved | null>(null);
  const [box, setBox] = useState<DOMRect | null>(null);
  const read = useCallback(() => { try { setSaved(JSON.parse(sessionStorage.getItem(STORE) || "null")); } catch { setSaved(null); } }, []);
  useEffect(() => { read(); window.addEventListener("mp-tour", read); return () => window.removeEventListener("mp-tour", read); }, [read]);

  const steps = saved?.name === "home" ? HOME_STEPS : PROJECT_STEPS;
  const step = saved ? steps[saved.i] : null;
  const here = !!saved && (saved.name === "home" ? !base : !!base);

  const go = (i: number) => {
    if (!saved) return;
    if (i >= steps.length && saved.name === "home" && saved.base) {
      // The home tour carries on inside the project this device opened last.
      sessionStorage.setItem(STORE, JSON.stringify({ name: "project", i: 0, base: saved.base } satisfies Saved));
      location.href = saved.base + PROJECT_STEPS[0].path; return;
    }
    if (i >= steps.length || i < 0) { sessionStorage.removeItem(STORE); setSaved(null); return; }
    const next = { ...saved, i };
    sessionStorage.setItem(STORE, JSON.stringify(next));
    const s = steps[i];
    setSaved(next);
    if (s.path && base && !location.pathname.startsWith(base + s.path)) router.push(base + s.path);
  };
  const close = () => { sessionStorage.removeItem(STORE); setSaved(null); };

  // Walk to the step's page, then find its target (pages load data first, so keep looking for a few seconds).
  useLayoutEffect(() => {
    if (!here || !step) return;
    if (step.path && base && !pathname.startsWith(base + step.path)) { router.push(base + step.path); return; }
    let off = false, tries = 0, el: Element | null = null;
    const place = () => { if (!off && el) setBox(el.getBoundingClientRect()); };
    const find = () => {
      if (off) return;
      el = document.querySelector(step.target);
      if (!el && tries++ < 30) return void setTimeout(find, 150);
      if (!el) el = document.querySelector("main h1");
      // Scroll smoothly and let the highlight follow; it glides from the last spot instead of blinking.
      el?.scrollIntoView({ block: "center", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
      requestAnimationFrame(place);
    };
    find();
    window.addEventListener("resize", place); window.addEventListener("scroll", place, true);
    return () => { off = true; window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [here, step, base, pathname, router]);

  useEffect(() => {
    if (!here) return;
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") close(); if (e.key === "ArrowRight") go((saved?.i || 0) + 1); if (e.key === "ArrowLeft") go((saved?.i || 0) - 1); };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  });

  if (!here || !step || !saved) return null;
  const pad = 8;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;
  const below = box ? box.bottom + 180 < vh || box.top < vh / 2 : true;
  const tipTop = box ? (below ? Math.min(box.bottom + pad + 12, vh - 200) : Math.max(box.top - pad - 12, 12)) : vh / 2;
  const last = saved.i === steps.length - 1;

  return (
    <div className="tour" role="dialog" aria-modal="true" aria-labelledby="tour-t">
      <div className="tour__catch" onClick={(e) => e.stopPropagation()} />
      {box && <div className="tour__hole" style={{ top: box.top - pad, left: box.left - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} />}
      <div className={`tour__tip${below ? "" : " tour__tip--up"}${box ? "" : " is-waiting"}`} style={{ top: tipTop }}>
        <div className="tour__dots" aria-hidden="true">{steps.map((_, i) => <span key={i} className={i === saved.i ? "is-on" : i < saved.i ? "is-done" : ""} />)}</div>
        <p className="visually-hidden">{saved.i + 1} / {steps.length}</p>
        <div key={saved.i} className="tour__text">
          <h2 id="tour-t">{step.title}</h2>
          <p>{step.body}</p>
        </div>
        <div className="tour__btns">
          <button className="btn btn--quiet btn--sm" onClick={close}>그만 보기</button>
          <span className="tour__nav">
            {saved.i > 0 && <button className="btn btn--sm" onClick={() => go(saved.i - 1)}>이전</button>}
            <button className="btn btn--primary btn--sm" onClick={() => go(saved.i + 1)} autoFocus>{last ? (saved.name === "home" && saved.base ? "작품 안 둘러보기" : "끝내기") : "다음"}</button>
          </span>
        </div>
      </div>
    </div>
  );
}
