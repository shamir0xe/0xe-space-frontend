import { afterEach, describe, expect, it, vi } from "vitest";
import ViTerminal, { TERMINAL_INPUT_ATTR } from "@/helpers/terminals/viTerminal";

const setup = (opts: { focus?: boolean; secret?: boolean } = {}) => {
  const line = document.createElement("div");
  const cursor = document.createElement("div");
  const onLineEnd = vi.fn<(line: string) => void>();
  const onLineChange = vi.fn<(line: string, cursor: number) => void>();
  const [closure, press, , , setLine] = ViTerminal({
    secretRef: { current: opts.secret ?? false },
    ref: { current: line },
    cursorRef: { current: cursor },
    getFocus: () => opts.focus ?? true,
    onLineEnd,
    onLineChange,
  });
  const key = (k: string) => press({ key: k } as KeyboardEvent);
  const type = (text: string) => [...text].forEach(key);
  return { line, cursor, onLineEnd, onLineChange, closure, key, type, setLine };
};

let cleanup: (() => void) | null = null;
afterEach(() => {
  cleanup?.();
  cleanup = null;
});

describe("ViTerminal", () => {
  it("setLine replaces the line and the cursor and reports the change", () => {
    const t = setup();
    cleanup = t.closure;
    t.setLine("post ls", 4);
    expect(t.line.textContent).toBe("post ls");
    expect(t.cursor.style.left).toBe("4ch");
    expect(t.onLineChange).toHaveBeenLastCalledWith("post ls", 4);

    t.key("Enter");
    expect(t.onLineEnd).toHaveBeenCalledWith("post ls");
    expect(t.onLineChange).toHaveBeenLastCalledWith("", 0);
  });

  it("setLine does nothing while another component has the focus", () => {
    const t = setup({ focus: false });
    cleanup = t.closure;
    t.setLine("hello", 5);
    expect(t.line.textContent).toBe("");
    expect(t.onLineChange).not.toHaveBeenCalled();
  });

  it("moves the cursor with left/right arrows in insert mode", () => {
    const t = setup();
    cleanup = t.closure;
    t.type("abc");
    t.key("ArrowLeft");
    t.key("ArrowLeft");
    expect(t.onLineChange).toHaveBeenLastCalledWith("abc", 1);
    t.key("X");
    expect(t.onLineChange).toHaveBeenLastCalledWith("aXbc", 2);
    t.key("ArrowRight");
    expect(t.onLineChange).toHaveBeenLastCalledWith("aXbc", 3);
  });

  it("steps through the command history with up/down arrows in insert mode", () => {
    const t = setup();
    cleanup = t.closure;
    t.type("help");
    t.key("Enter");
    t.type("whoami");
    t.key("Enter");

    t.key("ArrowUp");
    expect(t.onLineChange).toHaveBeenLastCalledWith("whoami", 6);
    t.key("ArrowUp");
    expect(t.onLineChange).toHaveBeenLastCalledWith("help", 4);
    t.key("ArrowDown");
    expect(t.onLineChange).toHaveBeenLastCalledWith("whoami", 6);
  });

  it("ignores key events that come from the hidden touch input", () => {
    const t = setup();
    cleanup = t.closure;
    const input = document.createElement("input");
    input.setAttribute(TERMINAL_INPUT_ATTR, "");
    document.body.appendChild(input);
    input.dispatchEvent(new KeyboardEvent("keydown", { key: "a", bubbles: true }));
    expect(t.line.textContent).toBe("");

    document.dispatchEvent(new KeyboardEvent("keydown", { key: "b" }));
    expect(t.line.textContent).toBe("b");
    input.remove();
  });

  it("escapes markup in the rendered line", () => {
    const t = setup();
    cleanup = t.closure;
    t.setLine("<img src=x>&", 12);
    expect(t.line.querySelector("img")).toBeNull();
    expect(t.line.textContent).toBe("<img src=x>&");
  });

  it("shows asterisks for a secret line", () => {
    const t = setup({ secret: true });
    cleanup = t.closure;
    t.setLine("hunter2", 7);
    expect(t.line.textContent).toBe("*******");
  });
});
