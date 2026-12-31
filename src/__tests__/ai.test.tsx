import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, StrictMode } from "react";
import { createRoot, Root } from "react-dom/client";
import BaseAPI from "@/facades/apiCall/base";
import CookiesFacade from "@/facades/cookiesFacade";
import AiCMD from "@/commands/AiCMD";
import { cancelAiRequests } from "@/commands/AiCMD/pending";
import { shortModel, SPINNER, usd } from "@/commands/AiCMD/format";
import contents from "@/commands/HelpCMD/contents";
import { clearCookies, mockFetch } from "./helpers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const reply = (over: Record<string, unknown> = {}) => ({
  reply: "0xespace is a <b>terminal</b> site.\nTry help.",
  model: "openai/gpt-4.1-mini-2025-04-14",
  cost_usd: 0.0004,
  usage: {
    session: { requests: 3, prompt_tokens: 900, completion_tokens: 120, cost_usd: 0.0012 },
    total_cost_usd: 0.12,
    limit_usd: 0.5,
  },
  ...over,
});

let root: Root | null = null;
let el: HTMLElement;

const run = async (...args: string[]) => {
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => root!.render(AiCMD(...args)));
  return el;
};

const settle = () => act(async () => {});

/** A fetch that answers only when told to, and rejects like the real one when aborted. */
const pendingFetch = () => {
  let answer: (r: Response) => void = () => {};
  let signal: AbortSignal | undefined;
  const fetch = vi.fn(
    (_url: string, init: RequestInit) =>
      new Promise<Response>((resolve, reject) => {
        signal = init.signal ?? undefined;
        answer = resolve;
        signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")));
      }),
  );
  vi.stubGlobal("fetch", fetch);
  return {
    fetch,
    signal: () => signal,
    answer: (status: number, body: unknown) => answer(new Response(JSON.stringify(body), { status })),
  };
};

beforeEach(() => {
  clearCookies();
  BaseAPI.baseURL = "http://api.test/api/v1";
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  cancelAiRequests();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.innerHTML = "";
});

describe("ai command", () => {
  it("explains itself without a question", async () => {
    const out = await run();
    expect(out.textContent).toContain("usage: ai <question> | ai --usage");
  });

  it("asks guests to log in, without calling the API", async () => {
    const calls = mockFetch();
    const out = await run("hello");
    expect(out.textContent).toBe("ai: log in first (login or register)");
    expect(calls).toHaveLength(0);
  });

  it("spins while waiting, then shows the answer as text with its cost", async () => {
    vi.useFakeTimers();
    CookiesFacade.saveToken("tok");
    const f = pendingFetch();
    const out = await run("what", "is", "this", "site?");

    const [url, init] = f.fetch.mock.calls[0];
    expect(url).toBe("http://api.test/api/v1/ai/chat");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ message: "what is this site?" });
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");

    expect(out.textContent).toBe(SPINNER[0]);
    await act(async () => vi.advanceTimersByTime(120));
    expect(out.textContent).toBe(SPINNER[1]);
    await act(async () => vi.advanceTimersByTime(120 * 3));
    expect(out.textContent).toBe(SPINNER[0]);

    f.answer(200, reply());
    await settle();
    const [answer, footer] = out.querySelectorAll("p");
    expect(answer.textContent).toBe("0xespace is a <b>terminal</b> site.\nTry help.");
    expect(answer.querySelector("b")).toBeNull();
    expect(answer.className).toContain("whitespace-pre-wrap");
    // A Persian answer reads right to left.
    expect(answer.getAttribute("dir")).toBe("auto");
    expect(footer.textContent).toBe("gpt-4.1-mini-2025-04-14 · $0.0004 · session $0.0012 · $0.12 of $0.50 used");
  });

  it("shows no budget for admins", async () => {
    CookiesFacade.saveToken("tok");
    mockFetch({ status: 200, body: reply({ usage: { ...reply().usage, limit_usd: null } }) });
    const out = await run("hi");
    await settle();
    expect(out.querySelectorAll("p")[1].textContent).toBe("gpt-4.1-mini-2025-04-14 · $0.0004 · session $0.0012");
  });

  it.each([
    [403, { error: { code: "ai_budget_exceeded", message: "you have used up your AI budget" } }, "ai: you have used up your AI budget"],
    [429, { error: { code: "rate_limited", message: "too many requests" } }, "ai: too many questions, wait a minute"],
    [503, { error: { code: "ai_unavailable", message: "the AI provider is unavailable" } }, "ai: the AI provider is unavailable"],
    [401, { error: { code: "unauthorized", message: "invalid or expired token" } }, "ai: your session has expired, log in again"],
  ])("explains a %i", async (status, body, line) => {
    CookiesFacade.saveToken("tok");
    mockFetch({ status, body });
    const out = await run("hi");
    await settle();
    expect(out.textContent).toBe(line);
  });

  it("is cancelled by Ctrl+C while waiting", async () => {
    CookiesFacade.saveToken("tok");
    const f = pendingFetch();
    const out = await run("hi");
    expect(cancelAiRequests()).toBe(true);
    await settle();
    expect(f.signal()?.aborted).toBe(true);
    expect(out.textContent).toBe("ai: cancelled");
    // Nothing is left to cancel.
    expect(cancelAiRequests()).toBe(false);
  });

  it("asks once, even in StrictMode, which runs effects twice", async () => {
    CookiesFacade.saveToken("tok");
    const calls = mockFetch({ status: 200, body: reply() });
    el = document.createElement("div");
    document.body.appendChild(el);
    root = createRoot(el);
    await act(async () => root!.render(<StrictMode>{AiCMD("hi")}</StrictMode>));
    await settle();
    expect(calls).toHaveLength(1);
    expect(el.textContent).toContain("terminal");
  });

  it("--usage shows what the session spent", async () => {
    CookiesFacade.saveToken("tok");
    const calls = mockFetch({
      status: 200,
      body: { session: { requests: 1, prompt_tokens: 1, completion_tokens: 1, cost_usd: 0.0004 }, total_cost_usd: 0.2, limit_usd: 0.5 },
    });
    const out = await run("--usage");
    await settle();
    expect(calls[0].url).toBe("http://api.test/api/v1/ai/usage");
    expect(out.textContent).toBe("This session: 1 question, $0.0004 · $0.20 of $0.50 used");
  });

  it("is listed in help", () => {
    expect(contents.commands.some((c: { name: string }) => c.name === "ai")).toBe(true);
  });
});

describe("ai formatting", () => {
  it.each([
    [0, "$0"],
    [0.00004, "<$0.0001"],
    [0.0004, "$0.0004"],
    [0.0123, "$0.01"],
    [0.5, "$0.50"],
    [12.345, "$12.35"],
  ])("usd(%f) = %s", (n, s) => expect(usd(n)).toBe(s));

  it("drops the vendor from the model", () => {
    expect(shortModel("openai/gpt-4.1-mini")).toBe("gpt-4.1-mini");
    expect(shortModel("gpt-4.1-mini")).toBe("gpt-4.1-mini");
  });
});
