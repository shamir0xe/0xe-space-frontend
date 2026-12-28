import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import BaseAPI from "@/facades/apiCall/base";
import HelpCMD from "@/commands/HelpCMD";
import KeysCMD from "@/commands/KeysCMD";
import { SetKeyChat } from "@/commands/SetKeyCMD/SetKeyChat";
import { EDITABLE_KEYS } from "@/commands/SetKeyCMD/keys";
import { ChatStates } from "@/helpers/chat/Chat";
import User from "@/models/user";
import { mockFetch } from "./helpers";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const user = (overrides: Partial<User>): User => ({
  id: "U1",
  username: "jane",
  token: "t",
  name: null,
  email: null,
  is_admin: false,
  ...overrides,
});

let root: Root | null = null;
const render = async (element: JSX.Element): Promise<HTMLElement> => {
  const el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => root!.render(element));
  // Let pending fetches resolve.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return el;
};

beforeEach(() => {
  BaseAPI.baseURL = "http://api.test/api/v1";
});
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("help", () => {
  it("lists the admin commands and every editable key for an admin", async () => {
    const el = await render(HelpCMD(user({ is_admin: true })));
    expect(el.textContent).toContain("Admin commands:");
    for (const cmd of ["keys", "set_key <key>", "post new", "post edit <id>", "post delete <id>"]) {
      expect(el.textContent).toContain(cmd);
    }
    for (const { key, description } of EDITABLE_KEYS) {
      expect(el.textContent).toContain(key);
      expect(el.textContent).toContain(description);
    }
  });

  it("hides the admin section from other users and guests", async () => {
    const member = await render(HelpCMD(user({ is_admin: false })));
    expect(member.textContent).not.toContain("Admin commands:");

    // An admin flag without a session (e.g. a stale guest object) isn't enough.
    const guest = await render(HelpCMD(user({ is_admin: true, token: null })));
    expect(guest.textContent).not.toContain("Admin commands:");
  });
});

describe("keys", () => {
  it("lists the stored keys with visibility and a one-line preview", async () => {
    const calls = mockFetch({
      status: 200,
      body: {
        items: [
          { key: "about_me", value: "Hello\n\nthere", public: true, updated_at: "2026-01-02T00:00:00Z" },
          { key: "email_template_x", value: "x".repeat(100), public: false, updated_at: "2026-01-02T00:00:00Z" },
        ],
      },
    });
    const el = await render(<KeysCMD />);

    expect(calls[0].url).toBe("http://api.test/api/v1/kv");
    expect(el.textContent).toContain("about_me");
    expect(el.textContent).toContain("public");
    expect(el.textContent).toContain("Hello there");
    expect(el.textContent).toContain("private");
    expect(el.textContent).toContain(`${"x".repeat(60)}…`);
    expect(el.textContent).not.toContain("x".repeat(61));
  });

  it("shows the server's error, e.g. for non-admins", async () => {
    mockFetch({ status: 403, body: { error: { code: "forbidden", message: "admin access required" } } });
    const el = await render(<KeysCMD />);
    expect(el.textContent).toContain("Could not list the keys: admin access required");
  });
});

describe("set_key", () => {
  it("lists the editable keys when the key is unknown", async () => {
    const chat = new SetKeyChat(() => {}, "nope");
    expect(chat.state).toBe(ChatStates.FAILURE);
    const el = await render(chat.renderHistory());
    expect(el.textContent).toContain("Unknown key: nope");
    expect(el.textContent).toContain("about_me");
  });

  it("explains the usage when no key is given", async () => {
    const chat = new SetKeyChat(() => {}, undefined as unknown as string);
    const el = await render(chat.renderHistory());
    expect(el.textContent).toContain("Usage: set_key <key>");
    expect(el.textContent).toContain("topcoder");
  });
});
