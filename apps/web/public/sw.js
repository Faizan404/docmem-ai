/* DocMem service worker.
 *
 * - Pages: network first, so doctors always get the latest build; the last
 *   good copy is used when the clinic connection drops, then /offline.
 * - React Server Component payloads (?_rsc=…): network first with the same
 *   fallback. Partially prerendered routes fetch their dynamic part this way,
 *   so a cached page is only usable offline if its payload is cached too.
 * - Build assets (/_next/static, icons, fonts): cache first. Their file names
 *   are content-hashed, so a cached copy is never stale.
 * - Everything else (API calls, uploads) goes straight to the network.
 */

const VERSION = "v3";
const PAGES = `docmem-pages-${VERSION}`;
const ASSETS = `docmem-assets-${VERSION}`;
const OFFLINE_URL = "/offline.html";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(PAGES)
      .then((cache) => cache.addAll([OFFLINE_URL, "/manifest.webmanifest", "/icons/icon-192.png"]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith("docmem-") && ![PAGES, ASSETS].includes(k)).map((k) => caches.delete(k))),
      )
      .then(() => self.clients.claim()),
  );
});

function isAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    /\.(?:woff2?|png|svg|ico|webmanifest)$/.test(url.pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(PAGES).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(async () => (await caches.match(request)) || (await caches.match(OFFLINE_URL))),
    );
    return;
  }

  if (url.searchParams.has("_rsc") || request.headers.get("RSC") === "1") {
    // One cached payload per route; the _rsc value is a per-request cache buster.
    const key = new Request(`${url.origin}${url.pathname}?__rsc`);
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(PAGES).then((cache) => cache.put(key, copy));
          }
          return response;
        })
        .catch(async () => {
          const hit = await caches.match(key, { ignoreVary: true });
          if (hit) return hit;
          throw new Error("Offline and no cached payload for " + url.pathname);
        }),
    );
    return;
  }

  if (isAsset(url)) {
    event.respondWith(
      caches.match(request).then(
        (hit) =>
          hit ||
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(ASSETS).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
