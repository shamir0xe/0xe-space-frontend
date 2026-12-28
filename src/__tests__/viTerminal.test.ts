import { afterEach, describe, expect, it, vi } from "vitest";
import ViTerminal, { TERMINAL_INPUT_ATTR } from "@/helpers/terminals/viTerminal";

const setup = (opts: { focus?: boolean; secret?: boolean } = {}) => {
  const line = document.createElement("div");
  const cursor = document.createElement("div");
  const onLineEnd = vi.fn<(line: string) => void>();
  const onLineChange = vi.fn<(line: string, cursor: number) => void>();
  const onInterrupt = vi.fn<(line: string) => void>();
  const [closure, press, , , setLine, interrupt] = ViTerminal({
    secretRef: { current: opts.secret ?? false },
    ref: { current: line },
    cursorRef: { current: cursor },
    getFocus: () => opts.focus ?? true,
    onLineEnd,
    onLineChange,
    onInterrupt,
  });
  const key = (k: string) => press({ key: k } as KeyboardEvent);
  const type = (text: string) => [...text].forEach(key);
  const ctrlC = (extra: KeyboardEventInit = {}) =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "c", ctrlKey: true, cancelable: true, ...extra }),
    );
  return {
    line, cursor, onLineEnd, onLineChange, onInterrupt, closure, key, type, setLine, interrupt, ctrlC,
  };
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

  describe("w", () => {
    // Types the line, goes to normal mode and puts the cursor at `at`.
    const onLine = (text: string, at: number) => {
      const t = setup();
      cleanup = t.closure;
      t.type(text);
      t.key("Escape");
      t.key("0");
      for (let i = 0; i < at; i++) t.key("l");
      return t;
    };

    it("dw deletes the last word to the end of the line", () => {
      const t = onLine("foo bar", 4);
      t.type("dw");
      expect(t.line.textContent).toBe("foo\u00a0");
    });

    it("dw deletes a middle word with its space", () => {
      const t = onLine("foo bar baz", 4);
      t.type("dw");
      expect(t.line.textContent).toBe("foo\u00a0baz");
    });

    it("d2w deletes up to the end when fewer words are left", () => {
      const t = onLine("foo bar baz", 4);
      t.type("d2w");
      expect(t.line.textContent).toBe("foo\u00a0");
    });

    it("cw on the last word changes it", () => {
      const t = onLine("foo bar", 4);
      t.type("cwqux");
      expect(t.line.textContent).toBe("foo\u00a0qux");
    });

    it("cw changes a middle word and keeps the space after it", () => {
      const t = onLine("foo bar baz", 4);
      t.type("cwqux");
      expect(t.line.textContent).toBe("foo\u00a0qux\u00a0baz");
    });

    it("cw from inside a word changes the rest of it", () => {
      const t = onLine("foo bar baz", 5);
      t.type("cwX");
      expect(t.line.textContent).toBe("foo\u00a0bX\u00a0baz");
    });

    it("c2w changes through the end of the second word", () => {
      const t = onLine("foo bar baz", 0);
      t.type("c2wqux");
      expect(t.line.textContent).toBe("qux\u00a0baz");
    });

    it("cw on a space works like dw", () => {
      const t = onLine("foo  bar", 3);
      t.type("cwX");
      expect(t.line.textContent).toBe("fooXbar");
    });

    it("w alone stops on the last character of the last word", () => {
      const t = onLine("foo bar", 0);
      t.key("w");
      expect(t.cursor.style.left).toBe("4ch");
      t.key("w");
      expect(t.cursor.style.left).toBe("6ch");
    });
  });

  describe("e", () => {
    const onLine = (text: string, at: number) => {
      const t = setup();
      cleanup = t.closure;
      t.type(text);
      t.key("Escape");
      t.key("0");
      for (let i = 0; i < at; i++) t.key("l");
      return t;
    };

    it("moves to the end of the word, then of the next one", () => {
      const t = onLine("foo bar", 0);
      t.key("e");
      expect(t.cursor.style.left).toBe("2ch");
      t.key("e");
      expect(t.cursor.style.left).toBe("6ch");
    });

    it("de deletes to the end of the word, including its last letter", () => {
      const t = onLine("foo bar", 0);
      t.type("de");
      expect(t.line.textContent).toBe("\u00a0bar");
    });

    it("de from inside a word deletes the rest of it", () => {
      const t = onLine("foo bar", 1);
      t.type("de");
      expect(t.line.textContent).toBe("f\u00a0bar");
    });

    it("de at the end of a word deletes to the end of the next one", () => {
      const t = onLine("foo bar baz", 2);
      t.type("de");
      expect(t.line.textContent).toBe("fo\u00a0baz");
    });

    it("d2e deletes through the second word", () => {
      const t = onLine("foo bar baz", 0);
      t.type("d2e");
      expect(t.line.textContent).toBe("\u00a0baz");
    });

    it("de on the last word deletes to the end of the line", () => {
      const t = onLine("foo bar", 4);
      t.type("de");
      expect(t.line.textContent).toBe("foo\u00a0");
    });

    it("ce changes to the end of the word and keeps the space", () => {
      const t = onLine("foo bar", 0);
      t.type("cequx");
      expect(t.line.textContent).toBe("qux\u00a0bar");
    });
  });

  describe("Ctrl+C", () => {
    afterEach(() => {
      window.getSelection()?.removeAllRanges();
      document.body.innerHTML = "";
    });

    it("clears the line and reports what was typed", () => {
      const t = setup();
      cleanup = t.closure;
      t.type("ls fo");
      t.ctrlC();
      expect(t.onInterrupt).toHaveBeenCalledWith("ls fo");
      expect(t.line.textContent).toBe("");
      expect(t.onLineChange).toHaveBeenLastCalledWith("", 0);
      expect(t.onLineEnd).not.toHaveBeenCalled();
    });

    it("keeps the abandoned line out of the history", () => {
      const t = setup();
      cleanup = t.closure;
      t.type("help");
      t.key("Enter");
      t.type("oops");
      t.ctrlC();
      t.key("ArrowUp");
      expect(t.line.textContent).toBe("help");
    });

    it("returns to insert mode and drops a half-typed vi command", () => {
      const t = setup();
      cleanup = t.closure;
      t.type("abc");
      t.key("Escape");
      t.key("d");
      t.ctrlC();
      t.type("x");
      expect(t.line.textContent).toBe("x");
    });

    it("works while another component has the focus", () => {
      const t = setup({ focus: false });
      cleanup = t.closure;
      t.ctrlC();
      expect(t.onInterrupt).toHaveBeenCalledWith("");
    });

    it("leaves Cmd+C and Ctrl+Shift+C alone", () => {
      const t = setup();
      cleanup = t.closure;
      t.ctrlC({ ctrlKey: false, metaKey: true });
      t.ctrlC({ shiftKey: true });
      expect(t.onInterrupt).not.toHaveBeenCalled();
    });

    it("copies instead when text is selected", () => {
      const t = setup();
      cleanup = t.closure;
      const p = document.createElement("p");
      p.textContent = "some output";
      document.body.appendChild(p);
      window.getSelection()!.selectAllChildren(p);
      t.ctrlC();
      expect(t.onInterrupt).not.toHaveBeenCalled();
    });

    it("can be triggered without a key, e.g. from a button", () => {
      const t = setup();
      cleanup = t.closure;
      t.type("abc");
      t.interrupt();
      expect(t.onInterrupt).toHaveBeenCalledWith("abc");
      expect(t.line.textContent).toBe("");
    });
  });
});
