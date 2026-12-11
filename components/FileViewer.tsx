"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

type Doc = { name: string; url: string; mime?: string | null };

/** Draws the watermark across a canvas: diagonal, repeated, readable but not in the way. */
function stamp(ctx: CanvasRenderingContext2D, w: number, h: number, text: string) {
  ctx.save();
  const size = Math.max(14, Math.round(w / 38));
  ctx.font = `600 ${size}px "Pretendard Variable", Pretendard, sans-serif`;
  ctx.fillStyle = "rgba(20, 40, 34, 0.16)";
  ctx.translate(w / 2, h / 2);
  ctx.rotate(-Math.PI / 7);
  const step = ctx.measureText(text).width + size * 3;
  for (let y = -h; y < h; y += size * 5) for (let x = -w * 1.2 + ((y / (size * 5)) % 2) * step / 2; x < w * 1.2; x += step) ctx.fillText(text, x, y);
  ctx.restore();
}

async function pdfPages(url: string, mark: string, box: HTMLElement, cancelled: () => boolean) {
  const { getDocumentProxy } = await import("unpdf");
  const buf = await (await fetch(url)).arrayBuffer();
  const pdf = await getDocumentProxy(new Uint8Array(buf));
  const width = Math.min(box.clientWidth || 800, 1100);
  for (let i = 1; i <= pdf.numPages && !cancelled(); i++) {
    const page = await pdf.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const scale = (width / base.width) * Math.min(2, window.devicePixelRatio || 1);
    const vp = page.getViewport({ scale });
    const c = document.createElement("canvas");
    c.width = vp.width; c.height = vp.height; c.className = "viewer__page";
    c.setAttribute("aria-label", `${i}쪽`);
    const ctx = c.getContext("2d")!;
    await page.render({ canvasContext: ctx, viewport: vp } as any).promise;
    stamp(ctx, c.width, c.height, mark);
    box.appendChild(c);
  }
}

async function imagePage(url: string, mark: string, box: HTMLElement) {
  const img = new Image();
  img.crossOrigin = "anonymous";
  img.src = url;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth; c.height = img.naturalHeight; c.className = "viewer__page";
  const ctx = c.getContext("2d")!;
  ctx.drawImage(img, 0, 0);
  stamp(ctx, c.width, c.height, mark);
  box.appendChild(c);
}

/**
 * Opens a script or storyboard inside the app with the viewer's name burned into every page.
 * No download link: PDFs and photos are drawn onto canvases, so a screenshot carries the name.
 */
export function FileViewer({ doc, mark, onClose }: { doc: Doc; mark: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ok" | "unsupported" | "error">("loading");
  const pdf = doc.mime === "application/pdf" || /\.pdf$/i.test(doc.name);
  const img = (doc.mime || "").startsWith("image/") || /\.(png|jpe?g|webp|gif)$/i.test(doc.name);

  useEffect(() => {
    let off = false;
    const el = box.current;
    if (!el) return;
    el.innerHTML = "";
    if (!pdf && !img) { setState("unsupported"); return; }
    setState("loading");
    (pdf ? pdfPages(doc.url, mark, el, () => off) : imagePage(doc.url, mark, el))
      .then(() => !off && setState("ok"))
      .catch(() => !off && setState("error"));
    return () => { off = true; };
  }, [doc.url, mark, pdf, img]);

  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [onClose]);

  return (
    <div className="viewer" role="dialog" aria-modal="true" aria-label={doc.name} onContextMenu={(e) => e.preventDefault()}>
      <header className="viewer__bar">
        <span className="viewer__name">{doc.name}</span>
        <button className="iconbtn" aria-label="닫기" onClick={onClose} autoFocus><Icon name="x" size={22} /></button>
      </header>
      <div className="viewer__body">
        {state === "loading" && <p className="viewer__note">여는 중이에요</p>}
        {state === "unsupported" && <p className="viewer__note">이 파일은 앱 안에서 열 수 없어요. 대본은 PDF로 올려 달라고 연출팀에 알려 주세요.</p>}
        {state === "error" && <p className="viewer__note">파일을 열지 못했어요. 잠시 뒤 다시 열어 주세요.</p>}
        <div ref={box} className="viewer__pages" />
      </div>
    </div>
  );
}
