import { afterEach, describe, expect, it, vi } from "vitest";
import ViTerminal, { TERMINAL_INPUT_ATTR, VI_SELECTION_ATTR } from "@/helpers/terminals/viTerminal";
import TerminalModes from "@/helpers/terminals/viTerminal/modes";

const setup = (opts: { focus?: boolean; secret?: boolean } = {}) => {
  const line = document.createElement("div");
  const cursor = document.createElement("div");
  const onLineEnd = vi.fn<(line: string) => void>();
  const onLineChange = vi.fn<(line: string, cursor: number) => void>();
  const onInterrupt = vi.fn<(line: string) => void>();
  const onModeChange = vi.fn<(mode: TerminalModes) => void>();
  const onClick = vi.fn<() => void>();
  const onSetLine = vi.fn<() => void>();
  const [closure, press, , , setLine, interrupt] = ViTerminal({
    onClick,
    onSetLine,
    secretRef: { current: opts.secret ?? false },
    ref: { current: line },
    cursorRef: { current: cursor },
    getFocus: () => opts.focus ?? true,
    onLineEnd,
    onLineChange,
    onInterrupt,
    onModeChange,
  });
  const key = (k: string) => press({ key: k } as KeyboardEvent);
  const type = (text: string) => [...text].forEach(key);
  const ctrlC = (extra: KeyboardEventInit = {}) =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "c", ctrlKey: true, cancelable: true, ...extra }),
    );
  return {
    onClick, onSetLine, line, cursor, onLineEnd, onLineChange, onInterrupt, onModeChange, closure, key, type, setLine, interrupt, ctrlC,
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

  it("reports touch input and key presses separately", () => {
    const t = setup();
    cleanup = t.closure;
    t.setLine("a", 1);
    expect(t.onSetLine).toHaveBeenCalledTimes(1);
    expect(t.onClick).not.toHaveBeenCalled();
    t.key("b");
    expect(t.onClick).toHaveBeenCalledTimes(1);
    expect(t.onSetLine).toHaveBeenCalledTimes(1);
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

  describe("modes", () => {
    it("reports every mode change", () => {
      const t = setup();
      cleanup = t.closure;
      t.type("abc");
      t.key("Escape");
      expect(t.onModeChange).toHaveBeenLastCalledWith(TerminalModes.NORMAL);
      t.key("v");
      expect(t.onModeChange).toHaveBeenLastCalledWith(TerminalModes.VISUAL);
      t.key("Escape");
      expect(t.onModeChange).toHaveBeenLastCalledWith(TerminalModes.NORMAL);
      t.key("A");
      expect(t.onModeChange).toHaveBeenLastCalledWith(TerminalModes.INSERT);
      t.key("Escape");
      t.ctrlC();
      expect(t.onModeChange).toHaveBeenLastCalledWith(TerminalModes.INSERT);
    });
  });

  describe("visual mode", () => {
    const onLine = (text: string, at: number) => {
      const t = setup();
      cleanup = t.closure;
      t.type(text);
      t.key("Escape");
      t.key("0");
      for (let i = 0; i < at; i++) t.key("l");
      return t;
    };
    const selected = (t: ReturnType<typeof setup>) =>
      t.line.querySelector(`[${VI_SELECTION_ATTR}]`)?.textContent ?? "";

    it("highlights from where v was pressed to the cursor, in both directions", () => {
      const t = onLine("foo bar baz", 4);
      t.key("v");
      expect(selected(t)).toBe("b");
      t.key("e");
      expect(selected(t)).toBe("bar");
      t.type("bb");
      expect(selected(t)).toBe("foo\u00a0b");
      t.key("Escape");
      expect(selected(t)).toBe("");
      expect(t.line.textContent).toBe("foo\u00a0bar\u00a0baz");
    });

    it("d deletes the selection", () => {
      const t = onLine("foo bar baz", 4);
      t.type("ved");
      expect(t.line.textContent).toBe("foo\u00a0\u00a0baz");
      expect(t.onModeChange).toHaveBeenLastCalledWith(TerminalModes.NORMAL);
    });

    it("c changes the selection", () => {
      const t = onLine("foo bar baz", 4);
      t.type("vecqux");
      expect(t.line.textContent).toBe("foo\u00a0qux\u00a0baz");
    });

    it("y copies the selection and p pastes it after the cursor", () => {
      const t = onLine("foo bar", 0);
      t.type("vey");
      expect(t.line.textContent).toBe("foo\u00a0bar");
      t.key("$");
      t.key("p");
      expect(t.line.textContent).toBe("foo\u00a0barfoo");
    });

    it("$ and counts move the selection, and markup stays text", () => {
      const t = onLine("a <b> c", 0);
      t.type("2l");
      t.type("v$");
      expect(selected(t)).toBe("<b>\u00a0c");
      expect(t.line.querySelector("b")).toBeNull();
    });

    it("Enter runs the line and leaves visual mode", () => {
      const t = onLine("help", 0);
      t.key("v");
      t.key("Enter");
      expect(t.onLineEnd).toHaveBeenCalledWith("help");
      expect(t.onModeChange).toHaveBeenLastCalledWith(TerminalModes.NORMAL);
    });
  });

  describe("register", () => {
    const onLine = (text: string, at: number) => {
      const t = setup();
      cleanup = t.closure;
      t.type(text);
      t.key("Escape");
      t.key("0");
      for (let i = 0; i < at; i++) t.key("l");
      return t;
    };

    it("dw then P puts the word back", () => {
      const t = onLine("foo bar", 0);
      t.type("dw");
      expect(t.line.textContent).toBe("bar");
      t.key("P");
      expect(t.line.textContent).toBe("foo\u00a0bar");
    });

    it("ye copies without changing the line, and 2p pastes twice", () => {
      const t = onLine("ab cd", 0);
      t.type("ye");
      expect(t.line.textContent).toBe("ab\u00a0cd");
      t.key("$");
      t.type("2p");
      expect(t.line.textContent).toBe("ab\u00a0cdabab");
    });

    it("x and dd fill the register too", () => {
      const t = onLine("xyz", 0);
      t.key("x");
      t.key("p");
      expect(t.line.textContent).toBe("yxz");
      t.type("ddP");
      expect(t.line.textContent).toBe("yxz");
    });

    it("p does nothing before anything was copied", () => {
      const t = onLine("abc", 0);
      t.key("p");
      expect(t.line.textContent).toBe("abc");
    });
  });

  describe("Persian", () => {
    afterEach(() => vi.restoreAllMocks());

    /**
     * A fake layout of "ai سلام": "ai " is 10px a character from x=0, and the
     * Persian word is drawn right to left, 8px a letter, ending at x=30.
     */
    const fakeLayout = () => {
      const box = (i: number) => {
        const [left, width] = i < 3 ? [i * 10, 10] : [62 - (i - 3) * 8 - 8, 8];
        return { left, right: left + width, width, height: 16 } as DOMRect;
      };
      vi.spyOn(document, "createRange").mockImplementation(() => {
        let at = 0;
        return {
          setStart: (_n: Node, o: number) => (at = o),
          setEnd: () => {},
          getBoundingClientRect: () => box(at),
        } as unknown as Range;
      });
    };

    it("types Persian letters, digits, punctuation and the zero-width non-joiner", () => {
      const t = setup();
      cleanup = t.closure;
      t.type("ai می\u200cخواهم ۲ تا، چرا؟");
      t.key("Enter");
      expect(t.onLineEnd).toHaveBeenCalledWith("ai می\u200cخواهم ۲ تا، چرا؟");
    });

    it("puts the cursor on a Persian letter's real box", () => {
      fakeLayout();
      const t = setup();
      cleanup = t.closure;
      t.type("ai سلام");
      // Inserting at the end: after the last letter, on its left.
      expect(t.cursor.style.left).toBe("30px");
      t.key("Escape");
      // A block on the last letter.
      expect([t.cursor.style.left, t.cursor.style.width]).toEqual(["30px", "8px"]);
      t.key("h");
      expect([t.cursor.style.left, t.cursor.style.width]).toEqual(["38px", "8px"]);
      // Inserting before a right-to-left letter: a bar on its right side.
      t.key("i");
      expect([t.cursor.style.left, t.cursor.style.width]).toEqual(["44px", ""]);
      t.key("Escape");
      t.key("0");
      expect([t.cursor.style.left, t.cursor.style.width]).toEqual(["0px", "10px"]);
    });

    it("keeps one ch per character on ASCII lines", () => {
      fakeLayout();
      const t = setup();
      cleanup = t.closure;
      t.type("ai hello");
      expect([t.cursor.style.left, t.cursor.style.width]).toEqual(["8ch", ""]);
    });

    it("falls back to ch when nothing can be measured", () => {
      const t = setup();
      cleanup = t.closure;
      t.type("سلام");
      expect(t.cursor.style.left).toBe("4ch");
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
