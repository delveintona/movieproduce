"use client";
import { useEffect, useState } from "react";
import { Icon } from "@/components/Icon";

const KEY = "mp.install.dismissed";

/** Offers to put 콜타임 on the home screen: one tap on Android, a short how-to on iPhone. Hidden once installed. */
export function InstallHint() {
  const [prompt, setPrompt] = useState<any>(null);
  const [ios, setIos] = useState(false);
  const [show, setShow] = useState(false);

  useEffect(() => {
    const standalone = matchMedia("(display-mode: standalone)").matches || (navigator as any).standalone;
    if (standalone || localStorage.getItem(KEY)) return;
    const isIos = /iPhone|iPad|iPod/i.test(navigator.userAgent);
    setIos(isIos);
    if (isIos) setShow(true);
    const on = (e: Event) => { e.preventDefault(); setPrompt(e); setShow(true); };
    window.addEventListener("beforeinstallprompt", on);
    const done = () => setShow(false);
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", on); window.removeEventListener("appinstalled", done); };
  }, []);

  if (!show) return null;
  const close = () => { localStorage.setItem(KEY, "1"); setShow(false); };
  return (
    <aside className="install" aria-label="홈 화면에 추가">
      <img src="/icons/icon-192.png" alt="" width={40} height={40} className="install__icon" />
      <div className="install__text">
        <span className="strong">홈 화면에 콜타임 추가</span>
        <span className="muted small">{ios ? "아래 공유 버튼을 누르고 ‘홈 화면에 추가’를 고르세요. 인터넷이 약해도 바로 열려요." : "앱처럼 바로 열리고, 인터넷이 끊겨도 마지막 일정이 보여요."}</span>
      </div>
      {prompt && <button className="btn btn--sm btn--primary" onClick={async () => { prompt.prompt(); await prompt.userChoice; setPrompt(null); setShow(false); }}>추가</button>}
      <button className="iconbtn iconbtn--sm" aria-label="닫기" onClick={close}><Icon name="x" size={16} /></button>
    </aside>
  );
}
