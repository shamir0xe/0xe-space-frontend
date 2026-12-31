// The app's service worker. It caches nothing on purpose: every page and file
// comes from the network, so a new deploy shows up at once (no stale site).
// It's here so phones offer to install the app, and to show a short page
// instead of the browser's error when there's no connection.

const OFFLINE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#16191d"><title>0xespace · offline</title></head>
<body style="margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;background:#16191d;color:#dee2e6;font-family:ui-monospace,Menlo,monospace">
<div style="text-align:center;padding:1rem"><p>&gt; You're offline.</p>
<p style="color:#868e96">0xespace needs a connection.</p>
<button onclick="location.reload()" style="margin-top:1rem;padding:.5rem 1rem;background:#343a40;color:#fff;border:0;border-radius:4px;font:inherit">Try again</button></div>
</body></html>`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // Starts loading the page while the worker boots, so it adds no delay.
      await self.registration.navigationPreload?.enable();
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  // Only pages; everything else (scripts, the API, streams) is left to the browser.
  if (event.request.mode !== "navigate") return;
  event.respondWith(
    (async () => {
      try {
        return (await event.preloadResponse) || (await fetch(event.request));
      } catch {
        return new Response(OFFLINE, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
    })(),
  );
});
