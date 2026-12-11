/* 콜타임 offline worker.
 * - App code (/_next/static) never changes under a name: keep it forever, serve from here first.
 * - Screens: show the saved copy at once if the network is slow or gone, refresh it in the background.
 * - Data lives in the app's own saved copy (localStorage), so a screen opened offline still has its last data.
 */
const VERSION = "v3";
const STATIC = `ct-static-${VERSION}`;
const PAGES = `ct-pages-${VERSION}`;
const FONTS = `ct-fonts-${VERSION}`;
const SHELL = ["/", "/icons/icon-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(PAGES).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil((async () => {
    const keep = [STATIC, PAGES, FONTS];
    for (const k of await caches.keys()) if (!keep.includes(k)) await caches.delete(k);
    if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    await self.clients.claim();
  })());
});

const cacheFirst = async (req, name) => {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") (await caches.open(name)).put(req, res.clone());
  return res;
};

/** Network if it answers quickly; otherwise the saved copy, and the network result updates the saved copy. */
const fastPage = async (e, key) => {
  const cache = await caches.open(PAGES);
  const saved = await cache.match(key, { ignoreSearch: false });
  const net = (async () => {
    const res = (await e.preloadResponse) || (await fetch(e.request));
    if (res && res.ok) await cache.put(key, res.clone());
    return res;
  })();
  e.waitUntil(net.catch(() => {}));
  if (!saved) {
    try { return await net; } catch { return (await cache.match("/")) || Response.error(); }
  }
  const timeout = new Promise((r) => setTimeout(() => r(null), 1200));
  try { return (await Promise.race([net, timeout])) || saved; } catch { return saved; }
};

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  if (url.origin === "https://cdn.jsdelivr.net") return e.respondWith(cacheFirst(req, FONTS));
  if (url.origin !== location.origin) return; // database, storage, maps: always live
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/m/") || url.pathname === "/go") return;
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/") || url.pathname.startsWith("/_next/static/media/")) {
    return e.respondWith(cacheFirst(req, STATIC));
  }
  // In-app moves (RSC requests) stay live: if they fail offline, Next falls back to a full page load, which lands below.
  if (req.mode === "navigate") {
    const key = new Request(url.origin + url.pathname);
    return e.respondWith(fastPage(e, key));
  }
});

/** The app asks to keep the other screens of a production ready, so they open offline too. */
self.addEventListener("message", (e) => {
  if (e.data?.type !== "warm" || !Array.isArray(e.data.urls)) return;
  e.waitUntil((async () => {
    const cache = await caches.open(PAGES);
    for (const u of e.data.urls) {
      const key = new Request(new URL(u, location.origin).origin + new URL(u, location.origin).pathname);
      if (await cache.match(key)) continue;
      try { const res = await fetch(u, { credentials: "same-origin" }); if (res.ok) await cache.put(key, res); } catch {}
    }
  })());
});
