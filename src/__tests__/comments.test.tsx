import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot } from "react-dom/client";
import BaseAPI from "@/facades/apiCall/base";
import Comments from "@/components/pages/Blog/Comments";
import { mockFetch } from "./helpers";

const guest = { id: "G", username: "guest", token: null, is_admin: false };
const member = { id: "U", username: "me", token: "t", is_admin: false };
let currentUser: typeof guest | typeof member = guest;

vi.mock("@/components/AuthContext", () => ({
  useAuth: () => ({ user: currentUser }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const comment = (id: string, content: string) => ({
  id,
  post_id: "1",
  content,
  author: { id: "A", username: "ann", name: null },
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
  rating_avg: null,
  rating_count: 0,
});

const page = (items: unknown[], total: number) => ({
  status: 200,
  body: { items, page: 1, page_size: 20, total },
});

const render = async (): Promise<HTMLElement> => {
  const el = document.createElement("div");
  document.body.appendChild(el);
  await act(async () => {
    createRoot(el).render(<Comments postID="1" />);
  });
  // Let the first page of comments resolve.
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
  return el;
};

const button = (el: HTMLElement, text: string): HTMLButtonElement => {
  const found = [...el.querySelectorAll("button")].find((b) => b.textContent === text);
  if (!found) throw new Error(`no button "${text}" in: ${el.textContent}`);
  return found;
};

const click = (el: HTMLElement, text: string) =>
  act(async () => {
    button(el, text).click();
  });

beforeEach(() => {
  BaseAPI.baseURL = "http://api.test/api/v1";
  currentUser = guest;
});
afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("Blog Comments", () => {
  it("loads the first page right away", async () => {
    const calls = mockFetch(page([], 0));
    await render();
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe("http://api.test/api/v1/posts/1/comments?page=1&page_size=20");
  });

  it("renders nothing for a guest when there are no comments", async () => {
    mockFetch(page([], 0));
    const el = await render();
    expect(el.innerHTML).toBe("");
  });

  it("offers Add a comment to a logged-in user when there are none", async () => {
    currentUser = member;
    mockFetch(page([], 0));
    const el = await render();
    expect(el.querySelector("textarea")).toBeNull();
    await click(el, "Add a comment");
    expect(el.querySelector("textarea")).not.toBeNull();
  });

  it("shows a single comment without a toggle", async () => {
    mockFetch(page([comment("c1", "first!")], 1));
    const el = await render();
    expect(el.textContent).toContain("first!");
    expect(el.textContent).not.toMatch(/Show all|Hide comments/);
  });

  it("previews the first of several comments and expands to all", async () => {
    mockFetch(page([comment("c1", "one"), comment("c2", "two"), comment("c3", "three")], 3));
    const el = await render();
    expect(el.textContent).toContain("one");
    expect(el.textContent).not.toContain("two");

    await click(el, "Show all 3 comments");
    expect(el.textContent).toContain("two");
    expect(el.textContent).toContain("three");

    await click(el, "Hide comments");
    expect(el.textContent).not.toContain("two");
  });

  it("expands and counts a newly added comment", async () => {
    currentUser = member;
    const calls = mockFetch(page([comment("c1", "one")], 1), {
      status: 201,
      body: comment("c2", "mine"),
    });
    const el = await render();

    const textarea = el.querySelector("textarea")!;
    await act(async () => {
      // React tracks the value through the native setter.
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(textarea, "mine");
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await click(el, "Comment");

    expect(calls[1]).toMatchObject({ method: "POST", body: { content: "mine" } });
    expect(el.textContent).toContain("one");
    expect(el.textContent).toContain("mine");
    expect(button(el, "Hide comments")).toBeTruthy();
  });
});
