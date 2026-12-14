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
export async function savePdf(area: HTMLElement, orient: Orient, fileName: string) {
  const [{ domToCanvas }, { PDFDocument }] = await Promise.all([import("modern-screenshot"), import("pdf-lib")]);
  area.classList.add("is-capture");
  try {
    await nextFrame();
    if (document.fonts?.ready) await document.fonts.ready;
    const el = (area.firstElementChild as HTMLElement) || area;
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
