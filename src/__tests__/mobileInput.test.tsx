import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act } from "react";
import { createRoot, Root } from "react-dom/client";
import MobileInput from "@/components/pages/Terminal/MobileInput";
import { createBridge, TerminalBridge } from "@/components/pages/Terminal/terminalBridge";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mockPointer = (coarse: boolean) =>
  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => ({ matches: coarse && query === "(pointer: coarse)" })),
  );

let root: Root | null = null;
let el: HTMLElement;

const render = async (bridge: { current: TerminalBridge }, secret = false) => {
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  await act(async () => {
    root!.render(
      <MobileInput bridge={bridge} secretRef={{ current: secret }} getFocus={() => true} />,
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

  it("opens the keyboard on focus() and shows the arrow keys while focused", async () => {
    const bridge = fakeBridge();
    const input = (await render(bridge))!;
    expect(el.querySelector('[role="toolbar"]')).toBeNull();

    await act(async () => bridge.current.focus!());
    expect(document.activeElement).toBe(input);
    const buttons = [...el.querySelectorAll<HTMLButtonElement>('[role="toolbar"] button')];
    expect(buttons.map((b) => b.textContent)).toEqual(["←", "→", "↑", "↓"]);

    // Pressing a key must not take the focus away (that would close the keyboard).
    const down = new MouseEvent("mousedown", { bubbles: true, cancelable: true });
    buttons[2].dispatchEvent(down);
    expect(down.defaultPrevented).toBe(true);
    await act(async () => buttons[2].click());
    expect(bridge.current.press).toHaveBeenLastCalledWith("ArrowUp");
  });
});
