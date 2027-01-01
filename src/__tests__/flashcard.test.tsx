import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import BaseAPI from "@/facades/apiCall/base";
import CookiesFacade from "@/facades/cookiesFacade";
import TranslateCMD from "@/commands/TranslateCMD";
import { parseTranslateArgs } from "@/commands/TranslateCMD/args";
import FlashCardCMD from "@/commands/FlashCardCMD";
import { StudyChat } from "@/commands/FlashCardCMD/StudyChat";
import { cancelAiRequests } from "@/commands/AiCMD/pending";
import { interval, reviewDay } from "@/components/Flashcard/format";
import { ChatStates } from "@/helpers/chat/Chat";
import contents from "@/commands/HelpCMD/contents";
import { STUDY_TIMEOUT_MS } from "@/facades/apiCall/flashcard";
import { clearCookies, mockFetch } from "./helpers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const cardJSON = (term: string, over: Record<string, unknown> = {}) => ({
  id: `C-${term}`,
  lang: "en",
  lang_name: "English",
  term,
  source_lang: "en",
  source_text: term,
  state: "new",
  due_at: "2026-12-31T10:00:00Z",
  interval_days: 0,
  reps: 0,
  lapses: 0,
  content: {
    term,
    translation: "امکانات رفاهی",
    grammar: "noun · plural: amenities",
    ipa: "/əˈmiː.nə.ti/ (UK)",
    sounds_like: "uh-MEE-nuh-tee",
    meaning: "امکانات رفاهی / تسهیلات",
    usage: [{ text: "local amenities", meaning: "امکانات محلی" }],
    synonyms: [{ text: "facilities", meaning: "تأسیسات" }],
    antonyms: [],
    note: "Useful for <b>apartment</b> hunting!",
    examples: [{ text: "The flat is close to amenities.", translation: "آپارتمان به امکانات نزدیک است." }],
  },
  ...over,
});

const usage = { session: { requests: 2, prompt_tokens: 1, completion_tokens: 1, cost_usd: 0.002 }, total_cost_usd: 0.1, limit_usd: 0.5 };

const step = (term: string | null, counts = { new: 1, learning: 0, review: 0 }) => ({
  card: term ? cardJSON(term) : null,
  previews: term ? { again: 60, hard: 330, good: 600, easy: 345600 } : null,
  counts,
});

let root: Root | null = null;
let el: HTMLElement;
const mount = async (node: JSX.Element) => {
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => root!.render(node));
  return el;
};
const settle = () => act(async () => {});
const button = (label: string) =>
  [...el.querySelectorAll("a, button")].find((a) => a.textContent?.trim().startsWith(label)) as HTMLElement;
const press = (b: HTMLElement) =>
  act(async () => {
    b.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true }));
    b.click();
  });

beforeEach(() => {
  clearCookies();
  BaseAPI.baseURL = "http://api.test/api/v1";
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  cancelAiRequests();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("translate arguments", () => {
  it("takes --from, --to and --no-card anywhere", () => {
    expect(parseTranslateArgs(["--from", "persian", "--to", "deutsch", "خانه", "بزرگ"])).toEqual({
      text: "خانه بزرگ", from: "persian", to: "deutsch", save: true,
    });
    expect(parseTranslateArgs(["look", "up", "--no-card"])).toEqual({ text: "look up", save: false });
  });

  it.each([
    [["--from"], "--from needs a language, e.g. --from german"],
    [["--to", "--no-card", "x"], "--to needs a language, e.g. --to german"],
    [["--fast", "x"], "unknown option --fast"],
    [["--no-card"], "what should I translate?"],
  ])("explains %j", (args, msg) => expect(parseTranslateArgs(args)).toBe(msg));
});

describe("translate", () => {
  it("asks guests to log in", async () => {
    const calls = mockFetch();
    await mount(TranslateCMD("amenity"));
    expect(el.textContent).toBe("translate: log in first (login or register)");
    expect(calls).toHaveLength(0);
  });

  it("shows the whole card, Persian right to left, and what it cost", async () => {
    CookiesFacade.saveToken("tok");
    const calls = mockFetch({
      status: 200,
      body: { card: cardJSON("amenity"), translation: "امکانات رفاهی", saved: true, existing: false, cost_usd: 0.0009, usage },
    });
    await mount(TranslateCMD("--to", "persian", "amenity"));
    expect(calls[0].url).toBe("http://api.test/api/v1/translate");
    expect(calls[0].body).toEqual({ text: "amenity", to: "persian", save: true });
    await settle();
    expect(el.textContent).toContain("amenity");
    expect(el.textContent).toContain("🔊 IPA: /əˈmiː.nə.ti/ (UK)");
    expect(el.textContent).toContain("📝 Similar: facilities (تأسیسات)");
    expect(el.textContent).toContain("Saved as a new flash card · $0.0009 · session $0.0020 · $0.10 of $0.50 used");
    const meaning = [...el.querySelectorAll("p[dir=rtl]")].map((p) => p.textContent);
    expect(meaning).toContain("امکانات رفاهی / تسهیلات");
    expect(meaning).toContain("آپارتمان به امکانات نزدیک است.");
    expect(el.querySelector("bdi")?.textContent).toBe("امکانات محلی");
    // The AI's text is text, not markup.
    expect(el.querySelector("b")).toBeNull();
  });

  it("says when the card already existed, for free", async () => {
    CookiesFacade.saveToken("tok");
    mockFetch({ status: 200, body: { card: cardJSON("amenity"), translation: "x", saved: true, existing: true, cost_usd: 0, usage } });
    await mount(TranslateCMD("amenity"));
    await settle();
    expect(el.textContent).toContain("Already one of your cards · free");
  });

  it("explains errors as translate's", async () => {
    CookiesFacade.saveToken("tok");
    mockFetch({ status: 403, body: { error: { code: "ai_budget_exceeded", message: "x" } } });
    await mount(TranslateCMD("amenity"));
    await settle();
    expect(el.textContent).toBe("translate: you have used up your AI budget");
  });
});

describe("flash-card", () => {
  const study = async (...responses: Array<{ status: number; body?: unknown }>) => {
    CookiesFacade.saveToken("tok");
    const calls = mockFetch(...responses);
    const [view, chat] = FlashCardCMD();
    await mount(view);
    await settle();
    return { calls, chat: chat as StudyChat };
  };
  const back = () => el.querySelector("[data-revealed]") as HTMLElement;

  it("asks guests to log in", () => {
    const [view, chat] = FlashCardCMD();
    expect(chat).toBeNull();
    expect(view.props.children).toEqual(["flash-card: ", "log in first (login or register)"]);
  });

  it("hides the answer until shown, then answers with Anki's buttons", async () => {
    const { calls, chat } = await study({ status: 200, body: step("amenity") }, { status: 200, body: step("vivid") });
    expect(chat.state).toBe(ChatStates.IN_PROGRESS);
    expect(calls[0].url).toBe("http://api.test/api/v1/flashcards/next");
    expect(el.textContent).toContain("1 new · 0 learning · 0 to review");
    expect(el.textContent).toContain("amenity");
    expect(back().dataset.revealed).toBe("false");
    // The answer isn't on the page at all, not just hidden.
    expect(el.textContent).not.toContain("امکانات رفاهی / تسهیلات");
    expect(button("Good")).toBeUndefined();

    await press(button("Show answer"));
    expect(back().dataset.revealed).toBe("true");
    expect(el.textContent).toContain("امکانات رفاهی / تسهیلات");
    expect(["Again", "Hard", "Good", "Easy"].map((l) => button(l).textContent)).toEqual([
      "Again 1m", "Hard 6m", "Good 10m", "Easy 4d",
    ]);

    await press(button("Good"));
    await settle();
    expect(calls[1].url).toBe("http://api.test/api/v1/flashcards/C-amenity/review");
    expect(calls[1].body).toEqual({ rating: 3 });
    // The next card starts face down.
    expect(el.textContent).toContain("vivid");
    expect(back().dataset.revealed).toBe("false");
  });

  it("is played from the prompt: Enter flips, Enter is Good, 1-4 answer, q quits", async () => {
    const { calls, chat } = await study(
      { status: 200, body: step("amenity") },
      { status: 200, body: step("vivid") },
      { status: 200, body: step("brisk") },
    );
    await act(async () => void (await chat.recieve("")));
    expect(back().dataset.revealed).toBe("true");
    await act(async () => void (await chat.recieve("")));
    expect(calls[1].body).toEqual({ rating: 3 });

    await act(async () => void (await chat.recieve("2")));
    expect(calls).toHaveLength(2);
    expect(el.textContent).toContain("press Enter to show the answer");
    await act(async () => void (await chat.recieve("")));
    await act(async () => void (await chat.recieve("2")));
    expect(calls[2].body).toEqual({ rating: 2 });

    await act(async () => void (await chat.recieve("q")));
    expect(chat.state).toBe(ChatStates.SUCCESS);
    expect(el.textContent).toContain("flash-card: stopped after 2 answered.");
  });

  const more = () => el.querySelector("button[aria-expanded]") as HTMLButtonElement | null;

  it("reveals the meaning and one example, and the rest with Read more", async () => {
    const first = cardJSON("amenity");
    first.content.examples.push({ text: "A second example.", translation: "مثال دوم" });
    await study({ status: 200, body: { ...step("amenity"), card: first } }, { status: 200, body: step("vivid") });
    expect(more()).toBeNull();
    await press(button("Show answer"));
    expect(el.textContent).toContain("The flat is close to amenities.");
    for (const text of ["A second example.", "facilities", "noun · plural"]) expect(el.textContent).not.toContain(text);

    await act(async () => more()!.click());
    for (const text of ["A second example.", "facilities", "noun · plural"]) expect(el.textContent).toContain(text);
    // The first example isn't repeated in the details.
    expect(el.textContent!.split("The flat is close to amenities.")).toHaveLength(2);
    await act(async () => more()!.click());
    expect(el.textContent).not.toContain("facilities");

    // The next card starts closed.
    await act(async () => more()!.click());
    await press(button("Good"));
    await settle();
    await press(button("Show answer"));
    expect(more()!.textContent).toBe("Read more...");
    expect(el.textContent).not.toContain("facilities");
  });

  it("opens the details with m, only once revealed", async () => {
    const { calls, chat } = await study({ status: 200, body: step("amenity") });
    await act(async () => void (await chat.recieve("m")));
    expect(el.textContent).toContain("press Enter to show the answer");
    await act(async () => void (await chat.recieve("")));
    await act(async () => void (await chat.recieve("m")));
    expect(el.textContent).toContain("facilities");
    await act(async () => void (await chat.recieve("m")));
    expect(el.textContent).not.toContain("facilities");
    expect(calls).toHaveLength(1);
  });

  it("has no Read more on a card without details", async () => {
    const card = cardJSON("amenity");
    Object.assign(card.content, { grammar: "", usage: [], synonyms: [], note: "" });
    const { chat } = await study({ status: 200, body: { ...step("amenity"), card } });
    await act(async () => void (await chat.recieve("")));
    expect(more()).toBeNull();
    await act(async () => void (await chat.recieve("m")));
    expect(el.textContent).toContain("this card has no more details");
  });

  it("ends by itself, once, when there's nothing to study", async () => {
    CookiesFacade.saveToken("tok");
    mockFetch({ status: 200, body: step(null, { new: 0, learning: 0, review: 0 }) });
    const [view, chat] = FlashCardCMD();
    const onEnd = (chat!.onEnd = vi.fn());
    await mount(view);
    await settle();
    expect(el.textContent).toContain("Nothing to study right now.");
    expect(chat!.state).toBe(ChatStates.SUCCESS);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("ends by itself when the cards can't be read", async () => {
    const { chat } = await study({ status: 403, body: { error: { code: "forbidden", message: "x" } } });
    expect(el.textContent).toContain("flash-card: ");
    expect(chat.state).toBe(ChatStates.SUCCESS);
  });

  it("ends by itself after the last answer, given with a button", async () => {
    const { chat } = await study({ status: 200, body: step("amenity") }, { status: 200, body: step(null) });
    const onEnd = (chat.onEnd = vi.fn());
    await press(button("Show answer"));
    expect(chat.isEnded()).toBe(false);
    await press(button("Good"));
    await settle();
    expect(chat.state).toBe(ChatStates.SUCCESS);
    expect(onEnd).toHaveBeenCalledTimes(1);
  });

  it("leaves ending to the terminal on q and Ctrl+C", async () => {
    for (const stop of [(c: StudyChat) => void c.recieve("q"), (c: StudyChat) => void c.cancel("")]) {
      const { chat } = await study({ status: 200, body: step("amenity") });
      const onEnd = (chat.onEnd = vi.fn());
      await act(async () => stop(chat));
      expect(chat.isEnded()).toBe(true);
      expect(onEnd).not.toHaveBeenCalled();
    }
  });

  it("shows the reviews scheduled for another day, while studying and when done", async () => {
    const now = new Date();
    const upcoming = (count: number, days: number) => ({
      count,
      next_at: new Date(now.getFullYear(), now.getMonth(), now.getDate() + days, 12).toISOString(),
    });
    await study(
      { status: 200, body: { ...step("amenity"), upcoming: upcoming(1, 4) } },
      { status: 200, body: { ...step(null, { new: 0, learning: 0, review: 0 }), upcoming: upcoming(2, 1) } },
    );
    expect(el.textContent).toContain("1 new · 0 learning · 0 to review · 1 upcoming");
    await press(button("Show answer"));
    await press(button("Easy"));
    await settle();
    expect(el.textContent).toContain("Done for now: 1 answered. 2 cards scheduled, next review tomorrow.");
  });

  it("leaves scheduled reviews out when there are none, or the API doesn't send them", async () => {
    await study(
      { status: 200, body: { ...step("amenity"), upcoming: { count: 0, next_at: null } } },
      { status: 200, body: step(null, { new: 0, learning: 0, review: 0 }) },
    );
    expect(el.textContent).not.toContain("upcoming");
    await press(button("Show answer"));
    await press(button("Good"));
    await settle();
    expect(el.textContent).toContain("Done for now: 1 answered. Add cards");
  });

  it("stops on Ctrl+C, and its buttons stop working", async () => {
    const { calls, chat } = await study({ status: 200, body: step("amenity") });
    await act(async () => void (await chat.recieve("")));
    await act(async () => void chat.cancel(""));
    expect(chat.state).toBe(ChatStates.FAILURE);
    await settle();
    expect(el.textContent).toContain("stopped after 0 answered");
    expect(calls).toHaveLength(1);
  });

  describe("with a bad connection", () => {
    type Reply = "hang" | "offline" | { status: number; body?: unknown };
    // Like mockFetch, but a request can also hang until it is aborted, or fail.
    const studyWith = async (...replies: Reply[]) => {
      CookiesFacade.saveToken("tok");
      const calls: string[] = [];
      vi.stubGlobal("fetch", vi.fn((url: string, init: RequestInit) => {
        calls.push(`${init.method} ${url.replace("http://api.test/api/v1/flashcards/", "")} ${init.body ?? ""}`.trim());
        const reply = replies.shift()!;
        if (reply === "offline") return Promise.reject(new TypeError("Load failed"));
        if (reply === "hang") {
          return new Promise((_, reject) =>
            init.signal!.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError"))));
        }
        return Promise.resolve(new Response(JSON.stringify(reply.body), { status: reply.status }));
      }));
      const [view, chat] = FlashCardCMD();
      await mount(view);
      await settle();
      return { calls, chat: chat as StudyChat };
    };
    const ok = (body: unknown) => ({ status: 200, body });
    const good = async () => {
      await press(button("Show answer"));
      await press(button("Good"));
      await settle();
    };

    it("disables the card while waiting, then gives up and offers to try again", async () => {
      vi.useFakeTimers();
      try {
        const { calls } = await studyWith(ok(step("amenity")), "hang");
        await good();
        const ratings = ["Again", "Hard", "Good", "Easy"].map((l) => button(l) as HTMLButtonElement);
        expect(ratings.every((b) => b.disabled)).toBe(true);
        expect(back().className).toContain("flashcard-busy");
        await press(button("Easy"));
        expect(calls).toHaveLength(2);

        await act(async () => void (await vi.advanceTimersByTimeAsync(STUDY_TIMEOUT_MS)));
        expect(el.textContent).toContain("Connection problem");
        expect(button("Try again")).toBeDefined();
        expect(button("Good")).toBeUndefined();
        expect(back().className).not.toContain("flashcard-busy");
      } finally {
        vi.useRealTimers();
      }
    });

    it("sends the answer again when it didn't arrive", async () => {
      const { calls } = await studyWith(ok(step("amenity")), "offline", ok(step("amenity")), ok(step("vivid")));
      await good();
      await press(button("Try again"));
      await settle();
      expect(calls).toEqual(["GET next", 'POST C-amenity/review {"rating":3}', "GET next", 'POST C-amenity/review {"rating":3}']);
      expect(el.textContent).toContain("vivid");
      expect(back().dataset.revealed).toBe("false");
    });

    it.each([
      ["another card is next", step("vivid"), "vivid"],
      ["the same card is back with one more answer", { ...step("amenity"), card: cardJSON("amenity", { reps: 1 }) }, "amenity"],
    ])("doesn't rate twice when only the reply was lost: %s", async (_, next, term) => {
      const { calls, chat } = await studyWith(ok(step("amenity")), "offline", ok(next));
      await good();
      await act(async () => void (await chat.recieve("2")));
      expect(el.textContent).toContain("press Enter to try again");
      await act(async () => void (await chat.recieve("")));
      await settle();
      expect(calls).toHaveLength(3);
      expect(el.textContent).toContain(term);
      expect(back().dataset.revealed).toBe("false");
    });

    it("can try again when the first card doesn't load", async () => {
      const { chat } = await studyWith("offline", ok(step("amenity")));
      expect(el.textContent).toContain("Connection problem");
      expect(chat.state).toBe(ChatStates.IN_PROGRESS);
      await press(button("Try again"));
      await settle();
      expect(el.textContent).toContain("amenity");
    });

    it("can quit while waiting", async () => {
      const { chat } = await studyWith(ok(step("amenity")), "hang");
      await good();
      await act(async () => void (await chat.recieve("q")));
      expect(chat.state).toBe(ChatStates.SUCCESS);
    });
  });

  it("lists and deletes cards", async () => {
    CookiesFacade.saveToken("tok");
    const calls = mockFetch(
      { status: 200, body: { items: [cardJSON("amenity")], page: 1, page_size: 20, total: 1 } },
      { status: 200, body: { deleted: 1 } },
    );
    await mount(FlashCardCMD("ls")[0]);
    await settle();
    expect(calls[0].url).toBe("http://api.test/api/v1/flashcards?page=1&page_size=20");
    expect(el.textContent).toContain("amenity en امکانات رفاهی · new");
    await act(async () => root!.unmount());
    await mount(FlashCardCMD("rm", "amenity")[0]);
    await settle();
    expect(calls[1]).toMatchObject({ method: "DELETE", url: "http://api.test/api/v1/flashcards?term=amenity" });
    expect(el.textContent).toBe("Deleted 1 card.");
  });

  it("is listed in help with translate", () => {
    const names = contents.commands.map((c: { name: string }) => c.name);
    expect(names).toContain("translate");
    expect(names).toContain("flash-card");
  });
});

describe("intervals", () => {
  it.each([
    [30, "<1m"],
    [330, "6m"],
    [600, "10m"],
    [7200, "2h"],
    [86400, "1d"],
    [86400 - 300, "1d"],
    [3600 - 20, "1h"],
    [345600, "4d"],
    [86400 * 45, "1.5mo"],
    [86400 * 365 * 2, "2y"],
  ])("%i s is %s", (s, label) => expect(interval(s)).toBe(label));
});

describe("reviewDay", () => {
  const now = new Date(2027, 0, 1, 23, 30);
  it.each([
    [new Date(2027, 0, 1, 23, 45), "today at 23:45"],
    [new Date(2027, 0, 2, 1, 0), "tomorrow"],
    [new Date(2027, 0, 5, 1, 0), "in 4 days"],
  ])("%s is %s", (at, label) => expect(reviewDay(at, now)).toBe(label));
});
