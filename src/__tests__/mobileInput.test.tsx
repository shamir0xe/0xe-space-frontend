import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import MobileInput, { ArrowBar } from "@/components/pages/Terminal/MobileInput";
import { createBridge, scrollNeeded, TerminalBridge } from "@/components/pages/Terminal/terminalBridge";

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
    expect(buttons.map((b) => b.textContent)).toEqual(["←", "→", "↑", "↓"]);

    // Taking the focus would close the keyboard.
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    buttons[2].dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    await act(async () => buttons[2].click());
    expect(bridge.current.press).toHaveBeenLastCalledWith("ArrowUp");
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
