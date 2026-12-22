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
  /** The rows of the list, in order. A page ends only between two of them. */
  rows: string;
  /** Repeated at the top of every page, e.g. the table head. */
  head?: string;
  /** Rows that must not end a page (a scene title stays with its first take). */
  keepWithNext?: string;
};

/**
 * With `flow`, a long list runs on at full size: each page is filled, the break falls between rows,
 * the head repeats on every page and pages are numbered. Each page is drawn on its own, so phones never
 * have to hold one giant image (Safari and some Android browsers silently cut those off).
 */
export async function savePdf(area: HTMLElement, orient: Orient, fileName: string, flow?: PdfFlow) {
  const [{ domToCanvas }, { PDFDocument, StandardFonts, rgb }] = await Promise.all([import("modern-screenshot"), import("pdf-lib")]);
  area.classList.add("is-capture");
  try {
    await nextFrame();
    if (document.fonts?.ready) await document.fonts.ready;
    const el = (area.firstElementChild as HTMLElement) || area;
    if (flow) return await flowPdf(el, orient, fileName, flow, domToCanvas, PDFDocument, StandardFonts, rgb);
    const canvas = await domToCanvas(el, { scale: 2, backgroundColor: "#ffffff" });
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

    if (fullH <= boxH * 1.25) {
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

    download(await pdf.save(), fileName);
  } finally {
    area.classList.remove("is-capture");
  }
}

function download(bytes: Uint8Array, fileName: string) {
  const blob = new Blob([bytes as Uint8Array<ArrayBuffer>], { type: "application/pdf" });
  const name = `${fileName.replace(/[\\/:*?"<>|]/g, "").trim() || "일촬표"}.pdf`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

async function flowPdf(el: HTMLElement, orient: Orient, fileName: string, flow: PdfFlow, domToCanvas: any, PDFDocument: any, StandardFonts: any, rgb: any) {
  const page = orient === "landscape" ? { w: A4.h, h: A4.w } : A4;
  const boxW = page.w - MARGIN * 2, boxH = page.h - MARGIN * 2;
  const box = el.getBoundingClientRect();
  const perPt = box.width / boxW; // CSS px per PDF point
  const pageCss = boxH * perPt;
  const rows = Array.from(el.querySelectorAll<HTMLElement>(flow.rows));
  const head = flow.head ? Array.from(el.querySelectorAll<HTMLElement>(flow.head)) : [];
  const headCss = head.length ? Math.max(...head.map((h) => h.getBoundingClientRect().bottom)) - box.top : 0;
  const lastBottom = rows.length ? rows[rows.length - 1].getBoundingClientRect().bottom : box.top;
  const tailCss = Math.max(0, box.bottom - lastBottom); // padding under the list
  const r = rows.map((n) => { const b = n.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, glue: !!flow.keepWithNext && n.matches(flow.keepWithNext) }; });

  // Pages as runs of rows [from, to).
  const pages: [number, number][] = [];
  let i = 0;
  while (i < r.length) {
    const room = pageCss - headCss - tailCss;
    let j = i;
    while (j < r.length && r[j].bottom - r[i].top <= room) j++;
    if (j === i) j = i + 1; // a single row taller than a page
    while (j < r.length && j - 1 > i && r[j - 1].glue) j--; // never end on a scene title
    pages.push([i, j]);
    i = j;
  }
  if (!pages.length) pages.push([0, 0]);

  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const scale = Math.min(2, 2600 / Math.max(1, box.width)); // keep every page image small enough for phones
  for (let p = 0; p < pages.length; p++) {
    const [from, to] = pages[p];
    rows.forEach((n, k) => { n.style.display = k >= from && k < to ? "" : "none"; });
    await nextFrame();
    const canvas: HTMLCanvasElement = await domToCanvas(el, { scale, backgroundColor: "#ffffff" });
    const img = await pdf.embedJpg(await (await fetch(canvas.toDataURL("image/jpeg", 0.92))).arrayBuffer());
    const k = boxW / canvas.width;
    const w = canvas.width * k, h = Math.min(boxH, canvas.height * k);
    const pg = pdf.addPage([page.w, page.h]);
    pg.drawImage(img, { x: MARGIN, y: page.h - MARGIN - h, width: w, height: h });
    const label = `${p + 1} / ${pages.length}`;
    pg.drawText(label, { x: page.w - MARGIN - font.widthOfTextAtSize(label, 8), y: MARGIN / 2 - 3, size: 8, font, color: rgb(0.45, 0.45, 0.45) });
  }
  rows.forEach((n) => { n.style.display = ""; });
  download(await pdf.save(), fileName);
}
