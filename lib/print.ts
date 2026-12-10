"use client";
export type Orient = "portrait" | "landscape";

/** Sets the A4 direction for this one print, then opens the browser's print dialog (which also saves PDF). */
export function printDoc(orient: Orient) {
  const s = document.createElement("style");
  s.textContent = `@page { size: A4 ${orient}; margin: 8mm; }`;
  document.head.appendChild(s);
  document.body.dataset.orient = orient;
  setTimeout(() => {
    window.print();
    setTimeout(() => { s.remove(); delete document.body.dataset.orient; }, 400);
  }, 80);
}
