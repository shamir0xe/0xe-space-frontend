import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import BaseAPI from "@/facades/apiCall/base";
import CookiesFacade from "@/facades/cookiesFacade";
import { LoginChat } from "@/commands/LoginCMD/LoginChat";
import { SetKeyChat } from "@/commands/SetKeyCMD/SetKeyChat";
import { ChatStates } from "@/helpers/chat/Chat";
import TypeSetterMediator from "@/mediators/TypeSetterMediator";
import { clearCookies, mockFetch } from "./helpers";

const session = {
  token: "new-token",
  token_type: "Bearer",
  user: { id: "U1", username: "jane.doe1", email: "jane@example.com", name: null, is_admin: false },
};

beforeEach(() => {
  clearCookies();
  BaseAPI.baseURL = "http://api.test/api/v1";
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("Chat.cancel", () => {
  it("ends the chat and shows the abandoned input with ^C", () => {
    const chat = new LoginChat(vi.fn(), { current: false });
    const out = chat.cancel("jane");
    expect(chat.cancelled).toBe(true);
    expect(chat.isEnded()).toBe(true);
    expect(chat.state).toBe(ChatStates.FAILURE);
    expect(chat.history[chat.history.length - 1].props.children).toEqual(["jane", "^C"]);
    expect(out).toBeTruthy();
  });

  it("doesn't log in when cancelled while the server is answering", async () => {
    mockFetch({ status: 200, body: session });
    const setUser = vi.fn();
    const chat = new LoginChat(setUser, { current: false });
    await chat.recieve("jane.doe1");
    const pending = chat.recieve("s3cret-pass");
    chat.cancel("");
    await pending;
    expect(setUser).not.toHaveBeenCalled();
    expect(CookiesFacade.readToken()).toBeNull();
    expect(chat.state).toBe(ChatStates.FAILURE);
  });

  it("removes the editor of set_key", () => {
    mockFetch({ status: 200, body: { key: "cv", value: "old" } });
    const chat = new SetKeyChat(vi.fn(), "cv");
    expect(chat.history).toContain(chat.editor);
    chat.cancel("");
    expect(chat.history).not.toContain(chat.editor);
  });
});

describe("TypeSetterMediator.cancel", () => {
  it("stops a command being typed before it is entered", () => {
    vi.useFakeTimers();
    const press = vi.fn();
    TypeSetterMediator.initialize(press);
    TypeSetterMediator.enter("help");
    vi.advanceTimersByTime(200); // a letter or two
    TypeSetterMediator.cancel();
    vi.runAllTimers();
    const keys = press.mock.calls.map(([e]) => e.key);
    expect(keys).not.toContain("Enter");
    expect(keys.join("")).not.toContain("help");

    // A new command types normally afterwards.
    press.mockClear();
    TypeSetterMediator.enter("ls");
    vi.runAllTimers();
    expect(press.mock.calls.map(([e]) => e.key).slice(-3)).toEqual(["l", "s", "Enter"]);
  });
});
