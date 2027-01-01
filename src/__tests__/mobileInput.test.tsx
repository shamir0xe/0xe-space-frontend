import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import MobileInput, { ArrowBar } from "@/components/pages/Terminal/MobileInput";
import {
  createBridge,
  keepLineVisible,
  keyboardChange,
  scrollNeeded,
  TerminalBridge,
} from "@/components/pages/Terminal/terminalBridge";
import useTerminalEngine from "@/components/pages/Terminal/useTerminalEngine";
import { CursorProvider } from "@/components/CursorContext";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPointer = (coarse: boolean) =>
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: coarse && query === "(pointer: coarse)" })),
  );

let root: Root | null = null;
let el: HTMLElement;

const render = async (
  bridge: { current: TerminalBridge },
  secret = false,
  onFocusChange?: (focused: boolean) => void,
) => {
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => {
    root!.render(
      <>
        <MobileInput
          bridge={bridge}
          secretRef={{ current: secret }}
          getFocus={() => true}
          onFocusChange={onFocusChange}
        />
        <ArrowBar bridge={bridge} />
      </>,
    );
  });
  return el.querySelector("input");
};

const fakeBridge = () => {
  const bridge = { current: createBridge() };
  bridge.current.setLine = vi.fn();
  bridge.current.press = vi.fn();
  bridge.current.interrupt = vi.fn();
  return bridge;
};

beforeEach(() => mockPointer(true));
afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("MobileInput", () => {
  it("renders nothing on a desktop (fine pointer)", async () => {
    mockPointer(false);
    const bridge = fakeBridge();
    const input = await render(bridge);
    expect(input).toBeNull();
    expect(bridge.current.focus).toBeNull();
  });

  it("copies the typed text and the caret into the terminal", async () => {
    const bridge = fakeBridge();
    const input = (await render(bridge))!;
    await act(async () => input.focus());
    input.value = "post ls";
    input.setSelectionRange(7, 7);
    await act(async () => {
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(bridge.current.setLine).toHaveBeenCalledWith("post ls", 7);
  });

  it("sends Enter and hardware up/down arrows to the terminal", async () => {
    const bridge = fakeBridge();
    const input = (await render(bridge))!;
    for (const key of ["Enter", "ArrowUp", "ArrowDown"]) {
      const ev = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      await act(async () => {
        input.dispatchEvent(ev);
      });
      expect(ev.defaultPrevented).toBe(true);
      expect(bridge.current.press).toHaveBeenLastCalledWith(key);
    }
  });

  it("mirrors the terminal line back and switches to a password field for secrets", async () => {
    const bridge = fakeBridge();
    const input = (await render(bridge, true))!;
    bridge.current.onLineChange!("abc", 3);
    expect(input.value).toBe("abc");
    expect(input.type).toBe("password");
  });

  it("opens the keyboard on focus() and reports the focus changes", async () => {
    const onFocusChange = vi.fn<(focused: boolean) => void>();
    const bridge = fakeBridge();
    const input = (await render(bridge, false, onFocusChange))!;

    await act(async () => bridge.current.focus!());
    expect(document.activeElement).toBe(input);
    expect(onFocusChange).toHaveBeenLastCalledWith(true);

    await act(async () => input.blur());
    expect(onFocusChange).toHaveBeenLastCalledWith(false);
  });

  it("arrow bar presses keys without taking the focus from the input", async () => {
    const bridge = fakeBridge();
    await render(bridge);
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button')];
    expect(buttons.map((b) => b.textContent)).toEqual(["Tab", "←", "↑", "↓", "→", "^C"]);

    // Taking the focus would close the keyboard.
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    buttons[2].dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    await act(async () => buttons[2].click());
    expect(bridge.current.press).toHaveBeenLastCalledWith("ArrowUp");
  });

  it("arrow bar's Tab button completes the command, keeping the keyboard open", async () => {
    const bridge = fakeBridge();
    await render(bridge);
    const tab = el.querySelector<HTMLButtonElement>('[aria-label="Complete the command (Tab)"]')!;
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    tab.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    await act(async () => tab.click());
    expect(bridge.current.press).toHaveBeenLastCalledWith("Tab");
  });

  it("arrow bar's ^C button interrupts like Ctrl+C", async () => {
    const bridge = fakeBridge();
    await render(bridge);
    const cancel = el.querySelector<HTMLButtonElement>('[aria-label="Cancel (Ctrl+C)"]')!;
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    cancel.dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    await act(async () => cancel.click());
    expect(bridge.current.interrupt).toHaveBeenCalledTimes(1);
  });
});

describe("scrollNeeded", () => {
  const view = { top: 0, bottom: 500 };

  it("doesn't scroll when the line is already visible above the bar", () => {
    expect(scrollNeeded({ top: 200, bottom: 220 }, view, 56)).toBe(0);
    expect(scrollNeeded({ top: 400, bottom: 444 }, view, 56)).toBe(0);
  });

  it("scrolls down just enough when the line is behind the keyboard or bar", () => {
    expect(scrollNeeded({ top: 460, bottom: 480 }, view, 56)).toBe(36);
  });

  it("scrolls up just enough when the line is above the visible area", () => {
    expect(scrollNeeded({ top: -100, bottom: -80 }, view, 56)).toBe(-108);
  });

  it("uses the visual viewport offset (iOS pans it while the keyboard is open)", () => {
    expect(scrollNeeded({ top: 300, bottom: 320 }, { top: 250, bottom: 600 }, 56)).toBe(0);
    expect(scrollNeeded({ top: 200, bottom: 220 }, { top: 250, bottom: 600 }, 56)).toBe(-58);
  });
});

describe("MobileInput reveal", () => {
  it("only scrolls the page when the line is hidden", async () => {
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    vi.stubGlobal("visualViewport", {
      offsetTop: 0,
      height: 500,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    const bridge = fakeBridge();
    const input = (await render(bridge))!;
    await act(async () => input.focus());

    let rect = { top: 200, bottom: 220 };
    input.getBoundingClientRect = () => rect as DOMRect;
    expect(bridge.current.reveal!()).toBe(true);
    expect(scrollBy).not.toHaveBeenCalled();

    rect = { top: 470, bottom: 490 };
    bridge.current.reveal!();
    expect(scrollBy).toHaveBeenCalledWith(0, 46);
  });

  it("reports false when the input isn't focused, so the page scrolls as before", async () => {
    const bridge = fakeBridge();
    await render(bridge);
    expect(bridge.current.reveal!()).toBe(false);
  });
});

describe("keyboardChange", () => {
  const tall = { width: 390, height: 800 };

  it("recognizes the keyboard opening and closing", () => {
    expect(keyboardChange(tall, { width: 390, height: 450 })).toBe("opened");
    expect(keyboardChange({ width: 390, height: 450 }, tall)).toBe("closed");
  });

  it("ignores the address bar showing or hiding", () => {
    expect(keyboardChange(tall, { width: 390, height: 744 })).toBeNull();
    expect(keyboardChange({ width: 390, height: 744 }, tall)).toBeNull();
  });

  it("ignores rotations", () => {
    expect(keyboardChange(tall, { width: 800, height: 390 })).toBeNull();
  });
});

describe("MobileInput and the visible area", () => {
  const fakeViewport = (width: number, height: number) => {
    const listeners: Array<() => void> = [];
    const vv = {
      width,
      height,
      offsetTop: 0,
      addEventListener: (_: string, fn: () => void) => listeners.push(fn),
      removeEventListener: vi.fn(),
    };
    vi.stubGlobal("visualViewport", vv);
    const resize = (h: number, w = vv.width) => {
      vv.height = h;
      vv.width = w;
      listeners.forEach((fn) => fn());
      vi.advanceTimersByTime(200);
    };
    return resize;
  };

  // A focused input whose line is far below the visible area.
  const setupHiddenLine = async (onFocusChange?: (focused: boolean) => void) => {
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    const resize = fakeViewport(390, 800);
    const bridge = fakeBridge();
    const input = (await render(bridge, false, onFocusChange))!;
    await act(async () => input.focus());
    vi.advanceTimersByTime(400); // the focus-time reveal
    scrollBy.mockClear();
    input.getBoundingClientRect = () => ({ top: 2000, bottom: 2020 }) as DOMRect;
    return { scrollBy, resize, input };
  };

  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("scrolls the line into view when the keyboard opens", async () => {
    const { scrollBy, resize } = await setupHiddenLine();
    resize(450);
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });

  it("doesn't pull the page back when the address bar changes while scrolling", async () => {
    const { scrollBy, resize } = await setupHiddenLine();
    resize(744);
    resize(800);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("doesn't scroll on a keyboard resize right after the user scrolled", async () => {
    const { scrollBy, resize } = await setupHiddenLine();
    window.dispatchEvent(new Event("touchmove"));
    resize(450);
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("unfocuses the input when the keyboard closes without a blur (Android back)", async () => {
    const onFocusChange = vi.fn<(focused: boolean) => void>();
    const { resize, input } = await setupHiddenLine(onFocusChange);
    resize(450);
    await act(async () => resize(800));
    expect(document.activeElement).not.toBe(input);
    expect(onFocusChange).toHaveBeenLastCalledWith(false);
  });
});

describe("keepLineVisible", () => {
  const lineAt = (top: number) => {
    const el = document.createElement("div");
    el.getBoundingClientRect = () => ({ top, bottom: top + 20 }) as DOMRect;
    return el;
  };
  let scrollBy: ReturnType<typeof vi.fn>;
  beforeEach(() => {
    scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    vi.stubGlobal("visualViewport", { offsetTop: 0, height: 700 });
  });

  it("doesn't scroll a line that is visible below the header", () => {
    // The first prompt of a fresh page on a phone.
    keepLineVisible(lineAt(130));
    expect(scrollBy).not.toHaveBeenCalled();
  });

  it("scrolls up so the line comes out from under the sticky header", () => {
    keepLineVisible(lineAt(30));
    expect(scrollBy).toHaveBeenCalledWith(0, -26);
  });

  it("scrolls down just enough when the line is below the screen", () => {
    keepLineVisible(lineAt(900));
    expect(scrollBy).toHaveBeenCalledWith(0, 244);
  });

  it("does nothing without a line", () => {
    keepLineVisible(null);
    expect(scrollBy).not.toHaveBeenCalled();
  });
});

describe("typing on a phone", () => {
  const Page = () => {
    const { terminalRef, cursorRef, secretRef, bridge, getFocus } = useTerminalEngine({
      onLineEnd: () => {},
    });
    return (
      <>
        <div ref={terminalRef} data-testid="line" />
        <div ref={cursorRef} />
        <MobileInput bridge={bridge} secretRef={secretRef} getFocus={getFocus} />
      </>
    );
  };

  it("leaves the scrolling to the browser while typing, but scrolls on Enter", async () => {
    const scrollBy = vi.fn();
    vi.stubGlobal("scrollBy", scrollBy);
    vi.stubGlobal("visualViewport", {
      offsetTop: 0,
      height: 500,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    });
    el = document.createElement("div");
    document.body.appendChild(el);
    root = createRoot(el);
    await act(async () => root!.render(<CursorProvider><Page /></CursorProvider>));
    const input = el.querySelector("input")!;
    input.getBoundingClientRect = () => ({ top: 470, bottom: 490 }) as DOMRect;
    await act(async () => input.focus());
    scrollBy.mockClear();

    for (const text of ["l", "ls", "ls "]) {
      input.value = text;
      input.setSelectionRange(text.length, text.length);
      await act(async () => {
        input.dispatchEvent(new Event("input", { bubbles: true }));
      });
    }
    expect(el.querySelector('[data-testid="line"]')!.textContent).toBe("ls\u00a0");
    expect(scrollBy).not.toHaveBeenCalled();

    await act(async () => {
      input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(scrollBy).toHaveBeenCalledWith(0, 46);
  });
});
