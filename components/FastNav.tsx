"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Makes every in-app link a client-side jump: no page reload, the header and data stay in memory.
 * Pages a finger is about to tap (touch/hover) and every menu tab on screen are fetched ahead of time.
 */
export function FastNav() {
  const router = useRouter();
  useEffect(() => {
    const inApp = (a: HTMLAnchorElement | null) => {
      if (!a || !a.href || a.target || a.hasAttribute("download")) return null;
      const u = new URL(a.href, location.href);
      if (u.origin !== location.origin || u.pathname.startsWith("/api/") || u.pathname.startsWith("/m/") || u.pathname === "/go") return null;
      return u.pathname + u.search + u.hash;
    };
    const click = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const href = inApp((e.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null);
      if (!href) return;
      e.preventDefault();
      router.push(href);
    };
    const warm = (e: Event) => { const href = inApp((e.target as Element | null)?.closest?.("a") as HTMLAnchorElement | null); if (href) router.prefetch(href); };
    document.addEventListener("click", click);
    document.addEventListener("touchstart", warm, { passive: true });
    document.addEventListener("pointerover", warm, { passive: true });
    // Menu tabs are where people go next: fetch them while idle.
    const idle = (window as any).requestIdleCallback || ((f: () => void) => setTimeout(f, 600));
    const id = idle(() => document.querySelectorAll<HTMLAnchorElement>("a.tab, a.topbar__project, a.dayrow, a.projcard__main").forEach((a) => { const h = inApp(a); if (h) router.prefetch(h); }));
    return () => {
      document.removeEventListener("click", click);
      document.removeEventListener("touchstart", warm);
      document.removeEventListener("pointerover", warm);
      ((window as any).cancelIdleCallback || clearTimeout)(id);
    };
  }, [router]);
  return null;
}
