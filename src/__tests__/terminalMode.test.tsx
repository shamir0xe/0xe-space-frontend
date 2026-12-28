import { afterEach, describe, expect, it, vi } from "vitest";
import { act, createRef } from "react";
import { createRoot, Root } from "react-dom/client";
import Terminal from "@/components/pages/Terminal";
import { createBridge } from "@/components/pages/Terminal/terminalBridge";
import TerminalModes from "@/helpers/terminals/viTerminal/modes";

vi.mock("@/components/AuthContext", () => ({
  useAuth: () => ({ user: { id: "", username: "guest", token: null, name: null, email: null, is_admin: null } }),
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let el: HTMLElement;

const render = async (mode: TerminalModes, showMode = true) => {
  el = document.createElement("div");
  document.body.appendChild(el);
  root = createRoot(el);
  const cursor = createRef<HTMLDivElement>();
  await act(async () => {
    root!.render(
      <Terminal
        showLeading
        containerRef={createRef()}
        terminal={createRef()}
        cursor={cursor}
        cursorStatus
        commands={[]}
        responses={[]}
        bridge={{ current: createBridge() }}
        secretRef={{ current: false }}
        getFocus={() => true}
        mode={mode}
        showMode={showMode}
      />,
    );
  });
  return { status: el.querySelector('[role="status"]'), cursor: cursor.current! };
};

const pointer = (coarse: boolean) =>
  vi.stubGlobal("matchMedia", vi.fn((q: string) => ({ matches: coarse && q === "(pointer: coarse)" })));

afterEach(async () => {
  await act(async () => root?.unmount());
  root = null;
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("mode indicator", () => {
  it.each([
    [TerminalModes.INSERT, "-- INSERT --", true],
    [TerminalModes.NORMAL, "-- NORMAL --", false],
    [TerminalModes.VISUAL, "-- VISUAL --", false],
  ])("shows %s with its own cursor", async (mode, label, bar) => {
    pointer(false);
    const { status, cursor } = await render(mode);
    expect(status?.textContent).toBe(label);
    // A thin bar while inserting, a block otherwise.
    expect(cursor.className.includes("CursorBar")).toBe(bar);
  });

  it("colours each mode differently", async () => {
    pointer(false);
    const colours = new Set<string>();
    for (const mode of Object.values(TerminalModes)) {
      const { status } = await render(mode);
      colours.add(status!.className);
      await act(async () => root?.unmount());
      root = null;
    }
    expect(colours.size).toBe(3);
  });

  it("hides the mode line while something else has the keyboard", async () => {
    pointer(false);
    const { status } = await render(TerminalModes.NORMAL, false);
    expect(status).toBeNull();
  });

  it("hides the mode line on touch screens, which only insert", async () => {
    pointer(true);
    const { status } = await render(TerminalModes.INSERT);
    expect(status).toBeNull();
  });
});
