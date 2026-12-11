"use client";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/Icon";

type Doc = { name: string; url: string; mime?: string | null };

/** Draws the watermark across a canvas: diagonal, repeated, readable but not in the way. */
function stamp(ctx: CanvasRenderingContext2D, w: number, h: number, text: string) {
  ctx.save();
  const size = Math.max(14, Math.round(w / 38));
  ctx.font = `600 ${size}px "Pretendard Variable", Pretendard, sans-serif`;
  ctx.fillStyle = "rgba(20, 40, 34, 0.2)";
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

const toJpeg = (c: HTMLCanvasElement) => new Promise<Uint8Array>((ok, no) => c.toBlob((b) => b ? b.arrayBuffer().then((x) => ok(new Uint8Array(x))) : no(new Error("blob")), "image/jpeg", 0.88));

/**
 * The downloadable copy: every page redrawn as a picture with the name burned in, so the mark cannot be
 * lifted out of the file the way a separate text layer could. Pages keep their paper size.
 */
async function watermarkedFile(doc: Doc, mark: string, isPdf: boolean): Promise<Blob> {
  const { PDFDocument } = await import("pdf-lib");
  if (!isPdf) {
    const img = new Image(); img.crossOrigin = "anonymous"; img.src = doc.url; await img.decode();
    const c = document.createElement("canvas"); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const ctx = c.getContext("2d")!; ctx.drawImage(img, 0, 0); stamp(ctx, c.width, c.height, mark);
    return new Blob([(await toJpeg(c)) as BlobPart], { type: "image/jpeg" });
  }
  const { getDocumentProxy } = await import("unpdf");
  const src = await getDocumentProxy(new Uint8Array(await (await fetch(doc.url)).arrayBuffer()));
  const out = await PDFDocument.create();
  for (let i = 1; i <= src.numPages; i++) {
    const page = await src.getPage(i);
    const base = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 1600 / base.width });
    const c = document.createElement("canvas"); c.width = vp.width; c.height = vp.height;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, c.width, c.height);
    await page.render({ canvasContext: ctx, viewport: vp } as any).promise;
    stamp(ctx, c.width, c.height, mark);
    const jpg = await out.embedJpg(await toJpeg(c));
    out.addPage([base.width, base.height]).drawImage(jpg, { x: 0, y: 0, width: base.width, height: base.height });
  }
  out.setTitle(doc.name); out.setSubject(mark);
  return new Blob([(await out.save()) as BlobPart], { type: "application/pdf" });
}

/**
 * Opens a script or storyboard inside the app with the viewer's name burned into every page.
 * No download link: PDFs and photos are drawn onto canvases, so a screenshot carries the name.
 */
export function FileViewer({ doc, mark, who, onClose }: { doc: Doc; mark: string; who?: string; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [saving, setSaving] = useState(false);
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

  const download = async () => {
    setSaving(true);
    try {
      const blob = await watermarkedFile(doc, mark, pdf);
      const stem = doc.name.replace(/\.[^.]+$/, "");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${stem}${who ? `_${who}` : ""}.${pdf ? "pdf" : "jpg"}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch { alert("내려받지 못했어요. 잠시 뒤 다시 해 주세요."); }
    setSaving(false);
  };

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
        <span className="viewer__acts">
          {(pdf || img) && state === "ok" && <button className="btn btn--sm viewer__dl" onClick={download} disabled={saving}><Icon name="down" size={16} /> {saving ? "만드는 중" : "내려받기"}</button>}
          <button className="iconbtn" aria-label="닫기" onClick={onClose} autoFocus><Icon name="x" size={22} /></button>
        </span>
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
