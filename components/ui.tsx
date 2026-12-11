"use client";
import { useEffect, useState } from "react";
import { Icon } from "./Icon";

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <label className={`field${wide ? " field--wide" : ""}`}>
      <span className="field__label">{label}</span>
      {children}
      {hint && <span className="field__hint">{hint}</span>}
    </label>
  );
}

export function Empty({ title, body, children }: { title: string; body?: string; children?: React.ReactNode }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {body && <p>{body}</p>}
      {children && <div className="empty__actions">{children}</div>}
    </div>
  );
}

export function Skeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div className="skeleton" aria-busy="true" aria-label="불러오는 중">
      {Array.from({ length: rows }).map((_, i) => <span key={i} style={{ width: `${92 - i * 9}%` }} />)}
    </div>
  );
}

export function ErrorBox({ retry }: { retry: () => void }) {
  return (
    <div className="errorbox" role="alert">
      <p>불러오지 못했어요. 인터넷 연결을 확인하고 다시 시도해 주세요.</p>
      <button className="btn btn--quiet" onClick={retry}>다시 불러오기</button>
    </div>
  );
}

let toastSet: ((m: string) => void) | null = null;
export const toast = (m: string) => toastSet?.(m);
export function Toaster() {
  const [msg, setMsg] = useState("");
  useEffect(() => {
    toastSet = (m) => { setMsg(m); };
    return () => { toastSet = null; };
  }, []);
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(""), 2600);
    return () => clearTimeout(t);
  }, [msg]);
  return <div className="toast" role="status" aria-live="polite" data-show={msg ? "1" : "0"}>{msg}</div>;
}

/** Inline disclosure panel: the form opens in place, no modal. */
export function Drawer({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  // Stay on screen a moment after closing so the panel can fold away instead of vanishing.
  const [shown, setShown] = useState(open);
  useEffect(() => {
    if (open) return setShown(true);
    const t = setTimeout(() => setShown(false), 180);
    return () => clearTimeout(t);
  }, [open]);
  if (!open && !shown) return null;
  return (
    <section className={`panel${open ? "" : " is-leaving"}`} aria-label={title}>
      <header className="panel__head">
        <h3>{title}</h3>
        <button className="iconbtn" onClick={onClose} aria-label="닫기"><Icon name="close" /></button>
      </header>
      {children}
    </section>
  );
}

export function Confirm({ label, onYes, children = "삭제" }: { label: string; onYes: () => void; children?: React.ReactNode }) {
  const [ask, setAsk] = useState(false);
  if (!ask) return <button className="iconbtn iconbtn--danger" aria-label={label} onClick={() => setAsk(true)}><Icon name="trash" size={18} /></button>;
  return (
    <span className="confirm">
      <button className="btn btn--sm btn--danger" onClick={() => { setAsk(false); onYes(); }}>{children}</button>
      <button className="btn btn--sm btn--quiet" onClick={() => setAsk(false)}>취소</button>
    </span>
  );
}

export async function copyText(t: string, done = "복사했어요") {
  try { await navigator.clipboard.writeText(t); toast(done); } catch { toast("복사하지 못했어요"); }
}

/** Keeps typing local and saves once, on blur or Enter. */
export function SaveInput({ value, onSave, className = "input", ...rest }: { value: string; onSave: (v: string) => void; className?: string } & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [v, setV] = useState(value);
  useEffect(() => { setV(value); }, [value]);
  const commit = () => { if (v !== value) onSave(v); };
  return <input {...rest} className={className} value={v} onChange={(e) => setV(e.target.value)} onBlur={commit} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />;
}
