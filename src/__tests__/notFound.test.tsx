import { afterEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import NotFound from "@/components/pages/NotFound";

vi.mock("@/components/AuthContext", () => ({
  useAuth: () => ({ user: { id: "", username: "guest-1", token: null, name: null, email: null, is_admin: null } }),
}));
vi.mock("@/components/Lobby/notifications", () => ({
  useLobbyNotifications: () => ({ unread: [], invites: [], total: 0 }),
  visibleUnread: () => [],
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  document.body.innerHTML = "";
});

const render = async (path: string) => {
  const el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => {
    root!.render(
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<p>home page</p>} />
          <Route path="/blog" element={<p>blog page</p>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </MemoryRouter>,
    );
  });
  return el;
};

describe("not found page", () => {
  it("answers an unknown path like a shell", async () => {
    const el = await render("/nope/<b>x</b>");
    expect(el.textContent).toContain("cd: no such file or directory: /nope/<b>x</b>");
    expect(el.textContent).toContain("@guest-1");
    expect(el.querySelector("b")).toBeNull();
  });

  it("links to every page, in the header and below", async () => {
    const el = await render("/nope");
    const labels = [...el.querySelectorAll("a, button")].map((b) => b.textContent?.trim());
    for (const label of ["Terminal", "Blog", "Lobby"]) {
      expect(labels.filter((l) => l?.startsWith(label)).length).toBe(2);
    }
  });

  it("goes where the button says", async () => {
    const el = await render("/nope");
    const blog = [...el.querySelectorAll("section a")].find((b) => b.textContent?.trim() === "Blog")!;
    await act(async () => {
      blog.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    });
    expect(el.textContent).toContain("blog page");
  });
});
