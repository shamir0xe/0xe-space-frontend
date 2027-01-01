import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UserAPI } from "@/facades/apiCall";
import CookiesFacade from "@/facades/cookiesFacade";
import User from "@/models/user";
import postLoginProcess from "@/orchestrators/postLoginProcess";
import { clearCookies, mockFetch } from "./helpers";

const me = { id: "1", username: "neo" } as User;

beforeEach(() => clearCookies());
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("postLoginProcess", () => {
  it("restores the user and renews the token cookie", async () => {
    CookiesFacade.saveToken("tok");
    vi.spyOn(UserAPI, "me").mockResolvedValue(me);
    const save = vi.spyOn(CookiesFacade, "saveToken");
    const setUser = vi.fn();
    await postLoginProcess(setUser);
    expect(save.mock.calls).toEqual([["tok"]]);
    expect(setUser).toHaveBeenCalledWith({ ...me, token: "tok" });
  });

  it("doesn't bring the cookie back after a logout while loading", async () => {
    CookiesFacade.saveToken("tok");
    vi.spyOn(UserAPI, "me").mockImplementation(async () => {
      CookiesFacade.removeToken();
      return me;
    });
    await postLoginProcess(vi.fn());
    expect(CookiesFacade.readToken()).toBeNull();
  });

  it("doesn't renew a token the server rejects", async () => {
    CookiesFacade.saveToken("stale");
    const rejected = { status: 401, body: { error: { code: "unauthorized", message: "expired" } } };
    mockFetch(rejected, rejected);
    await expect(postLoginProcess(vi.fn())).rejects.toContain("expired");
    expect(CookiesFacade.readToken()).toBeNull();
  });
});
