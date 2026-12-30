// Repeat visits: files under assets/ carry a hash of their contents in their name, so a saved copy is never out of date.
// They are served from the device first. Everything else (the page itself, the database, Stripe) goes to the network as usual.
// ponytail: keeps the newest 600 files, oldest dropped first; move to per-release lists if storage ever matters.
const STORE = "blueberry-assets-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const root = new URL(self.registration.scope);
  if (event.request.method !== "GET" || url.origin !== root.origin || !url.pathname.startsWith(root.pathname + "assets/")) return;
  event.respondWith(
    caches.open(STORE).then(async (store) => {
      const saved = await store.match(event.request);
      if (saved) return saved;
      const fresh = await fetch(event.request);
      // An error page must never be saved under a file's name.
      if (fresh.ok && !(fresh.headers.get("content-type") ?? "").includes("text/html")) {
        event.waitUntil(
          store.put(event.request, fresh.clone()).then(async () => {
            const names = await store.keys();
            for (const old of names.slice(0, Math.max(0, names.length - 600))) await store.delete(old);
          }).catch(() => {}),
        );
      }
      return fresh;
    }),
  );
});
