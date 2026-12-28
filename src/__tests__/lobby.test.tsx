import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter } from "react-router-dom";
import BaseAPI from "@/facades/apiCall/base";
import CookiesFacade from "@/facades/cookiesFacade";
import { LobbyAPI } from "@/facades/apiCall";
import { createSSEParser, openEventStream } from "@/facades/apiCall/eventStream";
import { LobbyMessage } from "@/models/lobby";
import Lobby from "@/models/lobby";
import {
  addMessages,
  Entry,
  lobbyMeta,
  messageBounds,
  parseRoomLine,
  timeAgo,
} from "@/components/pages/Lobby/roomState";
import { validateLobbyArgs } from "@/commands/LobbyCMD/args";
import { LobbyCloseChat } from "@/commands/LobbyCMD/LobbyCloseChat";
import { ChatStates } from "@/helpers/chat/Chat";
import {
  LobbyNotifications,
  LobbyNotificationsContext,
  visibleUnread,
} from "@/components/Lobby/notifications";
import NavLinks from "@/components/Header/NavLinks";
import LobbyNotice from "@/components/Lobby/LobbyNotice";
import { clearCookies, mockFetch } from "./helpers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const message = (id: string, content = id): LobbyMessage => ({
  id,
  lobby: "devs",
  content,
  author: { id: "U1", username: "alice.cooper", name: null },
  created_at: new Date("2026-12-28T10:00:00Z"),
});

const ids = (entries: Entry[]) =>
  entries.map((e) => (e.kind === "message" ? e.message.id : `note:${e.key}`));

beforeEach(() => {
  clearCookies();
  BaseAPI.baseURL = "http://api.test/api/v1";
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("createSSEParser", () => {
  it("parses named JSON events split across chunks and skips heartbeats", () => {
    const parse = createSSEParser();
    expect(parse("retry: 3000\nevent: ready\ndata: {}\n\n: ping\n\nevent: mess")).toEqual([
      { event: "ready", data: {} },
    ]);
    expect(parse('age\ndata: {"id":"A",')).toEqual([]);
    expect(parse('"content":"hi"}\r\n\r\n')).toEqual([
      { event: "message", data: { id: "A", content: "hi" } },
    ]);
  });

  it("joins multi-line data and keeps text that isn't JSON", () => {
    const parse = createSSEParser();
    expect(parse("data: first\ndata: second\n\n")).toEqual([{ event: "message", data: "first\nsecond" }]);
  });
});

const streamResponse = (text: string, status = 200) =>
  new Response(
    new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(text));
        controller.close();
      },
    }),
    { status, headers: { "Content-Type": "text/event-stream" } },
  );

describe("openEventStream", () => {
  it("sends the headers, reports ready and events, and reconnects when the stream ends", async () => {
    vi.useFakeTimers();
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        streamResponse('event: ready\ndata: {}\n\nevent: message\ndata: {"id":"A"}\n\n'),
      )
      .mockResolvedValue(streamResponse("event: ready\ndata: {}\n\n"));
    vi.stubGlobal("fetch", fetchMock);
    const onEvent = vi.fn();
    const onOpen = vi.fn();
    const stop = openEventStream("http://api.test/x", {
      headers: () => ({ Authorization: "Bearer t" }),
      onEvent,
      onOpen,
      retryMs: 100,
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(fetchMock.mock.calls[0][1].headers).toMatchObject({
      Authorization: "Bearer t",
      Accept: "text/event-stream",
    });
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onEvent).toHaveBeenCalledWith({ event: "message", data: { id: "A" } });

    await vi.advanceTimersByTimeAsync(100);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(onOpen).toHaveBeenCalledTimes(2);

    stop();
    await vi.advanceTimersByTimeAsync(10_000);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("gives up on a lobby that doesn't exist (or is private)", async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    const onFatal = vi.fn();
    openEventStream("http://api.test/x", { headers: () => ({}), onEvent: vi.fn(), onFatal });
    await vi.advanceTimersByTimeAsync(60_000);
    expect(onFatal).toHaveBeenCalledWith(404);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

const lobbyJSON = {
  id: "L1",
  name: "devs",
  is_private: false,
  closed: false,
  closed_at: null,
  owner: { id: "U1", username: "alice.cooper", name: null },
  member_count: 2,
  role: "member",
  unread: 3,
  last_activity_at: "2026-12-28T10:00:00Z",
  created_at: "2026-12-01T10:00:00Z",
};

describe("LobbyAPI", () => {
  it("calls the lobby endpoints with the right paths, queries and bodies", async () => {
    CookiesFacade.saveToken("tok");
    const calls = mockFetch(
      { status: 200, body: { items: [lobbyJSON], page: 1, page_size: 20, total: 1 } },
      { status: 201, body: { ...lobbyJSON, name: "book-club", is_private: true, role: "owner" } },
      { status: 200, body: { items: [{ ...message("B"), created_at: "2026-12-28T10:00:00Z" }], has_more: true } },
      { status: 201, body: { ...message("C", "hi"), created_at: "2026-12-28T10:00:00Z" } },
      { status: 204 },
      { status: 200, body: { items: [{ name: "devs", unread: 3 }], total: 3 } },
      { status: 200, body: { lobby: "book-club", username: "bob.dylan1" } },
    );

    const page = await LobbyAPI.list();
    expect(page.items[0]).toMatchObject({ name: "devs", unread: 3, role: "member" });
    expect(page.items[0].last_activity_at).toBeInstanceOf(Date);
    const created = await LobbyAPI.create("book-club", true);
    expect(created.is_private).toBe(true);
    const slice = await LobbyAPI.messages("devs", { before: "B2" });
    expect(slice.has_more).toBe(true);
    expect(slice.items[0].created_at).toBeInstanceOf(Date);
    await LobbyAPI.send("devs", "hi");
    await LobbyAPI.markRead("devs", "C");
    expect((await LobbyAPI.unread()).total).toBe(3);
    await LobbyAPI.invite("book-club", "bob.dylan1");

    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual([
      "GET http://api.test/api/v1/lobbies?page=1&page_size=20",
      "POST http://api.test/api/v1/lobbies",
      "GET http://api.test/api/v1/lobbies/devs/messages?before=B2",
      "POST http://api.test/api/v1/lobbies/devs/messages",
      "POST http://api.test/api/v1/lobbies/devs/read",
      "GET http://api.test/api/v1/lobbies/unread",
      "POST http://api.test/api/v1/lobbies/book-club/invites",
    ]);
    expect(calls[1].body).toEqual({ name: "book-club", is_private: true });
    expect(calls[3].body).toEqual({ content: "hi" });
    expect(calls[4].body).toEqual({ message_id: "C" });
    expect(calls[6].body).toEqual({ username: "bob.dylan1" });
    expect(calls[0].headers.Authorization).toBe("Bearer tok");
  });
});

describe("room state", () => {
  it("adds older pages at the start and new messages at the end, without duplicates", () => {
    let entries = addMessages([], [message("05"), message("04")], "start");
    expect(ids(entries)).toEqual(["04", "05"]);
    entries = addMessages(entries, [message("02"), message("03")], "start");
    entries = [...entries, { kind: "note", key: "n1", node: "joined" }];
    // The same message from the stream and from catching up is shown once.
    entries = addMessages(entries, [message("06"), message("05")], "end");
    entries = addMessages(entries, [message("06")], "end");
    expect(ids(entries)).toEqual(["02", "03", "04", "05", "note:n1", "06"]);
    expect(messageBounds(entries)).toEqual({ oldest: "02", newest: "06" });
    expect(messageBounds([])).toEqual({ oldest: undefined, newest: undefined });
  });

  it("tells room commands from messages", () => {
    expect(parseRoomLine("hello")).toEqual({ message: "hello" });
    expect(parseRoomLine(" /Invite  @bob ")).toEqual({ command: { name: "invite", args: ["@bob"] } });
    expect(parseRoomLine("//shrug")).toEqual({ message: "/shrug" });
  });

  it("formats times and lobby details", () => {
    const now = new Date("2026-12-28T12:00:00Z");
    expect(timeAgo(new Date("2026-12-28T11:59:30Z"), now)).toBe("just now");
    expect(timeAgo(new Date("2026-12-28T11:55:00Z"), now)).toBe("5m ago");
    expect(timeAgo(new Date("2026-12-28T09:00:00Z"), now)).toBe("3h ago");
    expect(timeAgo(new Date("2026-12-26T12:00:00Z"), now)).toBe("2d ago");
    const l: Lobby = {
      ...lobbyJSON,
      role: "owner",
      closed: true,
      closed_at: now,
      member_count: 1,
      last_activity_at: new Date("2026-12-28T11:55:00Z"),
      created_at: now,
    };
    expect(lobbyMeta(l, now)).toBe("public · 1 member · owner · closed · 5m ago");
  });
});

describe("lobby command arguments", () => {
  it.each([
    [undefined, [], null],
    ["ls", ["2"], null],
    ["ls", ["0"], "Usage: lobby ls [page]"],
    ["new", ["devs"], null],
    ["new", ["devs", "--private"], null],
    ["new", [], "Usage: lobby new <name> [--private]"],
    ["new", ["a", "b"], "Usage: lobby new <name> [--private]"],
    ["open", ["devs"], null],
    ["close", [], "Usage: lobby close <name>"],
    ["invite", ["devs", "bob"], null],
    ["invite", ["devs"], "Usage: lobby invite <name> <handle>"],
    ["help", [], null],
  ])("lobby %s %j", (sub, args, want) => {
    expect(validateLobbyArgs(sub, args)).toBe(want);
  });

  it("shows the usage for unknown subcommands", () => {
    expect(validateLobbyArgs("dance", [])).toMatch(/^Usage: lobby/);
  });
});

describe("LobbyCloseChat", () => {
  it("closes only after the lobby's name is typed", async () => {
    const calls = mockFetch({ status: 200, body: { ...lobbyJSON, closed: true } });
    const wrong = new LobbyCloseChat("devs");
    await wrong.recieve("dev");
    expect(wrong.state).toBe(ChatStates.FAILURE);
    expect(calls).toHaveLength(0);

    const right = new LobbyCloseChat("devs");
    await right.recieve(" DEVS ");
    expect(right.state).toBe(ChatStates.SUCCESS);
    expect(calls[0].method).toBe("POST");
    expect(calls[0].url).toBe("http://api.test/api/v1/lobbies/devs/close");
  });
});

describe("unread notifications", () => {
  it("leaves out the lobby being viewed", () => {
    expect(visibleUnread({ devs: 2, "book-club": 3, empty: 0 }, "devs")).toEqual({
      unread: { "book-club": 3 },
      total: 3,
    });
  });

  let root: Root | null = null;
  let el: HTMLElement;
  afterEach(async () => {
    await act(async () => root?.unmount());
    root = null;
    document.body.innerHTML = "";
  });

  const render = async (value: Partial<LobbyNotifications>, node: JSX.Element) => {
    el = document.createElement("div");
    document.body.appendChild(el);
    root = createRoot(el);
    const ctx: LobbyNotifications = {
      unread: {},
      total: 0,
      invites: [],
      refresh: () => {},
      setActive: () => {},
      ...value,
    };
    await act(async () => {
      root!.render(
        <MemoryRouter>
          <LobbyNotificationsContext.Provider value={ctx}>{node}</LobbyNotificationsContext.Provider>
        </MemoryRouter>,
      );
    });
  };

  it("shows the unread count on the pink Lobby button", async () => {
    await render({ total: 3 }, <NavLinks current="terminal" />);
    const buttons = [...el.querySelectorAll("a")];
    expect(buttons.map((b) => b.textContent)).toEqual(["Blog", "Lobby3"]);
    expect(buttons[1].className).toContain("bg-pink-600");
    expect(el.querySelector('[aria-label="3 unread"]')).not.toBeNull();
  });

  it("colours each button like the page it opens", async () => {
    await render({}, <NavLinks current="lobby" />);
    const [terminal, blog] = [...el.querySelectorAll("a")];
    expect(terminal.textContent).toBe("Terminal");
    expect(terminal.className).toContain("bg-teal-800"); // the terminal's green header
    expect(blog.textContent).toBe("Blog");
    expect(blog.className).toContain("bg-cyan-900"); // the blog's cyan header
  });

  it("hides the badge without unread messages and the current tab", async () => {
    await render({ total: 0 }, <NavLinks current="lobby" />);
    expect([...el.querySelectorAll("a")].map((b) => b.textContent)).toEqual(["Terminal", "Blog"]);
  });

  it("lists lobbies with new messages and invites in the terminal notice", async () => {
    await render({ unread: { devs: 2 }, total: 2, invites: ["secret", "devs"] }, <LobbyNotice />);
    expect(el.textContent).toContain("New messages in *devs (2)");
    expect(el.textContent).toContain("You were invited to secret");
    expect(el.textContent).not.toContain("invited to secret, devs");
  });

  it("shows nothing when there is nothing new", async () => {
    await render({}, <LobbyNotice />);
    expect(el.textContent).toBe("");
  });
});
