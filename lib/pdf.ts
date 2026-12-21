"use client";
import type { Orient } from "./print";

/** A4 in PDF points, and the 8mm margin the print dialog used. */
const A4 = { w: 595.28, h: 841.89 };
const MARGIN = 22.7;

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));

/**
 * Draws the sheet in `area` (the hidden .print-area) to an A4 PDF and downloads it straight away:
 * no print dialog, so it works the same on phones, the home-screen app and in-app browsers.
 * A sheet a little taller than one page is shrunk onto one page; a much longer one is split over pages.
 */
export type PdfFlow = {
  /** Rows the page may end after (never inside one). */
  rows: string;
  /** Repeated at the top of every following page, e.g. the table head. */
  head?: string;
};

/**
 * With `flow`, a long list runs on at full size: each page is filled, the break falls between rows,
 * the head repeats on every page and pages are numbered.
 */
export async function savePdf(area: HTMLElement, orient: Orient, fileName: string, flow?: PdfFlow) {
  const [{ domToCanvas }, { PDFDocument, StandardFonts, rgb }] = await Promise.all([import("modern-screenshot"), import("pdf-lib")]);
  area.classList.add("is-capture");
  try {
    await nextFrame();
    if (document.fonts?.ready) await document.fonts.ready;
    const el = (area.firstElementChild as HTMLElement) || area;
    const canvas = await domToCanvas(el, { scale: 2, backgroundColor: "#ffffff" });
    // Where rows end, in canvas pixels, measured while the sheet is still laid out.
    const box = el.getBoundingClientRect();
    const k = canvas.width / box.width;
    const ys = (sel: string) => Array.from(el.querySelectorAll(sel)).map((n) => Math.round((n.getBoundingClientRect().bottom - box.top) * k));
    const breaks = flow ? Array.from(new Set(ys(flow.rows))).sort((a, b) => a - b) : [];
    const headEnd = flow?.head ? Math.max(0, ...ys(flow.head)) : 0;

    const page = orient === "landscape" ? { w: A4.h, h: A4.w } : A4;
    const boxW = page.w - MARGIN * 2, boxH = page.h - MARGIN * 2;
    const pdf = await PDFDocument.create();
    const fitW = boxW / canvas.width; // points per canvas pixel at full width
    const fullH = canvas.height * fitW;

    const addSlice = async (src: HTMLCanvasElement, scale: number) => {
      const img = await pdf.embedJpg(await (await fetch(src.toDataURL("image/jpeg", 0.92))).arrayBuffer());
      const w = src.width * scale, h = src.height * scale;
      pdf.addPage([page.w, page.h]).drawImage(img, { x: (page.w - w) / 2, y: page.h - MARGIN - h, width: w, height: h });
    };

    if (flow) {
      const pagePx = Math.floor(boxH / fitW);
      const end = breaks.length ? Math.min(canvas.height, breaks[breaks.length - 1] + 4) : canvas.height; // no page of bare padding
      const parts: { from: number; to: number }[] = [];
      let y = 0;
      while (y < end - 1) {
        const room = parts.length ? pagePx - headEnd : pagePx;
        const limit = y + room;
        let to = limit >= end ? end : Math.max(...breaks.filter((b) => b > y && b <= limit), 0);
        if (to <= y) to = Math.min(limit, end); // one row taller than a page: cut it
        parts.push({ from: y, to });
        y = to;
      }
      const font = await pdf.embedFont(StandardFonts.Helvetica);
      for (let i = 0; i < parts.length; i++) {
        const { from, to } = parts[i];
        const head = i > 0 ? headEnd : 0;
        const part = document.createElement("canvas");
        part.width = canvas.width; part.height = head + (to - from);
        const ctx = part.getContext("2d")!;
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, part.width, part.height);
        if (head) ctx.drawImage(canvas, 0, 0, part.width, head, 0, 0, part.width, head);
        ctx.drawImage(canvas, 0, from, part.width, to - from, 0, head, part.width, to - from);
        await addSlice(part, fitW);
        const label = `${i + 1} / ${parts.length}`;
        const pg = pdf.getPage(i);
        pg.drawText(label, { x: page.w - MARGIN - font.widthOfTextAtSize(label, 8), y: MARGIN / 2 - 3, size: 8, font, color: rgb(0.45, 0.45, 0.45) });
      }
    } else if (fullH <= boxH * 1.25) {
      await addSlice(canvas, Math.min(fitW, boxH / canvas.height));
    } else {
      const slicePx = Math.floor(boxH / fitW);
      for (let y = 0; y < canvas.height; y += slicePx) {
        const part = document.createElement("canvas");
        part.width = canvas.width; part.height = Math.min(slicePx, canvas.height - y);
        const ctx = part.getContext("2d")!;
        ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, part.width, part.height);
        ctx.drawImage(canvas, 0, y, part.width, part.height, 0, 0, part.width, part.height);
        await addSlice(part, fitW);
      }
    }

    const blob = new Blob([(await pdf.save()) as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
    const name = `${fileName.replace(/[\\/:*?"<>|]/g, "").trim() || "일촬표"}.pdf`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  } finally {
    area.classList.remove("is-capture");
  }
}
