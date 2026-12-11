"use client";
import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const TABS = ["callsheet", "cuts", "contacts", "locations", "schedule", "files"];
const LAST = "mp.last";

/**
 * Home-screen app plumbing: the offline worker, a note when the signal is gone,
 * and opening the app straight into the production (or personal link) used last on this phone.
 */
export function AppShell() {
  const path = usePathname();
  const search = useSearchParams();
  const router = useRouter();
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);

  useEffect(() => {
    const set = () => setOffline(!navigator.onLine);
    set();
    window.addEventListener("online", set); window.addEventListener("offline", set);
    return () => { window.removeEventListener("online", set); window.removeEventListener("offline", set); };
  }, []);

  // Remember where this phone works, and keep that production's screens ready for offline use.
  useEffect(() => {
    const m = path?.match(/^\/(p|a)\/([^/]+)/);
    if (!m) return;
    const base = `/${m[1]}/${m[2]}`;
    localStorage.setItem(LAST, base);
    const urls = m[1] === "p" ? [base, ...TABS.map((t) => `${base}/directing/${t}`)] : [base];
    navigator.serviceWorker?.ready.then((r) => r.active?.postMessage({ type: "warm", urls })).catch(() => {});
  }, [path]);

  // Opened from the home-screen icon: go straight back to the last production.
  useEffect(() => {
    if (path !== "/" || search.get("app") !== "1") return;
    const last = localStorage.getItem(LAST);
    if (last) router.replace(last);
  }, [path, search, router]);

  if (!offline) return null;
  return <div className="offline" role="status">인터넷이 끊겼어요. 마지막으로 본 내용을 보여 주고 있어요. 지금 고친 내용은 저장되지 않아요.</div>;
}
