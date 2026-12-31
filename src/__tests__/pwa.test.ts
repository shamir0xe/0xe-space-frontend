import { describe, expect, it, vi } from "vitest";
import manifestText from "../../public/manifest.webmanifest?raw";
import swSource from "../../public/sw.js?raw";
import html from "../../index.html?raw";

const icons = Object.keys(import.meta.glob("../../public/*.png")).map((f) => f.replace("../../public", ""));

describe("the web app manifest", () => {
  const manifest = JSON.parse(manifestText);

  it("makes the site an installable, full-screen app", () => {
    expect(manifest).toMatchObject({ name: "0xespace", start_url: "/", scope: "/", display: "standalone" });
    expect(manifest.background_color).toBe("#16191d");
  });

  it("has the icons phones need, and they exist", () => {
    for (const icon of manifest.icons) expect(icons).toContain(icon.src);
    const sizes = manifest.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes} ${i.purpose}`);
    expect(sizes).toEqual(expect.arrayContaining(["192x192 any", "512x512 any", "512x512 maskable"]));
  });

  it("is linked from the page, with the app tags", () => {
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(html).toContain("viewport-fit=cover");
    expect(html).toContain('<meta name="theme-color" content="#16191d" />');
  });
});

describe("the service worker", () => {
  type Handler = (event: unknown) => void;
  const load = () => {
    const handlers: Record<string, Handler> = {};
    const self = {
      addEventListener: (type: string, fn: Handler) => (handlers[type] = fn),
      skipWaiting: vi.fn(),
      clients: { claim: vi.fn(async () => {}) },
      registration: { navigationPreload: { enable: vi.fn(async () => {}) } },
    };
    new Function("self", swSource)(self);
    return { handlers, self };
  };
  const fetchEvent = (mode: string, preload: Response | undefined = undefined) => {
    const event = {
      request: { mode, url: "https://0xespace.com/lobby/x" },
      preloadResponse: Promise.resolve(preload),
      respondWith: vi.fn(),
    };
    return event;
  };

  it("leaves everything but pages to the browser, and caches nothing", () => {
    const { handlers } = load();
    for (const mode of ["cors", "no-cors", "same-origin"]) {
      const event = fetchEvent(mode);
      handlers.fetch(event);
      expect(event.respondWith).not.toHaveBeenCalled();
    }
    expect(swSource).not.toMatch(/caches\./);
  });

  it("serves pages from the network, with navigation preload", async () => {
    const { handlers, self } = load();
    let waited: Promise<unknown> = Promise.resolve();
    handlers.activate({ waitUntil: (p: Promise<unknown>) => (waited = p) });
    await waited;
    expect(self.registration.navigationPreload.enable).toHaveBeenCalled();
    expect(self.clients.claim).toHaveBeenCalled();

    const page = new Response("fresh");
    const event = fetchEvent("navigate", page);
    handlers.fetch(event);
    expect(await event.respondWith.mock.calls[0][0]).toBe(page);

    vi.stubGlobal("fetch", vi.fn(async () => new Response("from network")));
    const noPreload = fetchEvent("navigate");
    handlers.fetch(noPreload);
    expect(await (await noPreload.respondWith.mock.calls[0][0]).text()).toBe("from network");
    vi.unstubAllGlobals();
  });

  it("shows an offline page when there's no connection", async () => {
    const { handlers } = load();
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const event = fetchEvent("navigate");
    handlers.fetch(event);
    const res: Response = await event.respondWith.mock.calls[0][0];
    expect(res.status).toBe(503);
    expect(await res.text()).toContain("You're offline.");
    vi.unstubAllGlobals();
  });
});
