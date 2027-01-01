import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import Home from "@/components/Home";
import { AuthProvider } from "@/components/AuthContext";
import { CursorProvider } from "@/components/CursorContext";
import BaseAPI from "@/facades/apiCall/base";
import CookiesFacade from "@/facades/cookiesFacade";
import { clearCookies } from "./helpers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const none = { new: 0, learning: 0, review: 0 };
const card = {
  card: { id: "C1", lang: "en", term: "amenity", state: "new", content: { term: "amenity", meaning: "x" } },
  previews: { again: 60, hard: 330, good: 600, easy: 345600 },
  counts: { ...none, new: 1 },
};
const done = { card: null, previews: null, counts: none };
const user = { id: "U1", username: "jane.doe1", email: "jane@example.com", name: null, is_admin: false };

let root: Root;
let el: HTMLElement;
/** The replies to the flash card requests, in order. */
let replies: Array<{ status: number; body: unknown }>;

beforeEach(async () => {
  clearCookies();
  BaseAPI.baseURL = "http://api.test/api/v1";
  CookiesFacade.saveToken("tok");
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false })));
  vi.stubGlobal("scrollBy", vi.fn());
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const r = url.includes("/flashcards/") ? replies.shift()! : { status: 200, body: user };
    return new Response(JSON.stringify(r.body), { status: r.status });
  }));
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () =>
    root.render(
      <AuthProvider>
        <MemoryRouter>
          <CursorProvider>
            <Home />
          </CursorProvider>
        </MemoryRouter>
      </AuthProvider>,
    ),
  );
});
afterEach(async () => {
  await act(async () => root.unmount());
  el.remove();
  vi.unstubAllGlobals();
});

const type = (line: string) =>
  act(async () => {
    for (const key of [...line, "Enter"]) document.dispatchEvent(new KeyboardEvent("keydown", { key }));
  });
/** The "@user >" before the line, hidden while an interactive command has it. */
const atPrompt = () =>
  [...el.querySelectorAll("div")].some((d) => d.textContent?.startsWith("@") && d.className.includes("table-cell"));
/** The next line is a command, not an answer to the session. */
const expectCommandsWork = async () => {
  await type("no-such-command");
  expect(el.textContent).toMatch(/>\s*no-such-command/);
};

describe("the prompt after flash-card", () => {
  it("comes back by itself after the last answer", async () => {
    replies = [{ status: 200, body: card }, { status: 200, body: done }];
    await type("flash-card");
    expect(el.textContent).toContain("amenity");
    expect(atPrompt()).toBe(false);
    await type("");
    await type("3");
    await act(async () => {});
    expect(el.textContent).toContain("Done for now: 1 answered.");
    expect(atPrompt()).toBe(true);
    await expectCommandsWork();
  });

  it("comes back by itself when there's nothing to study", async () => {
    replies = [{ status: 200, body: done }];
    await type("flash-card");
    await act(async () => {});
    expect(el.textContent).toContain("Nothing to study right now.");
    expect(atPrompt()).toBe(true);
    await expectCommandsWork();
  });

  it("comes back after q", async () => {
    replies = [{ status: 200, body: card }];
    await type("flash-card");
    await type("q");
    expect(el.textContent).toContain("stopped after 0 answered");
    expect(atPrompt()).toBe(true);
    await expectCommandsWork();
  });
});
