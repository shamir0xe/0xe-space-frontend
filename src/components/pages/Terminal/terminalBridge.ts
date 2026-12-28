import { SetLine } from "@/helpers/terminals/viTerminal";

/**
 * Connects the terminal engine (ViTerminal) with the hidden touch input. Home
 * fills in setLine/press; MobileInput fills in the rest while it is mounted.
 */
export type TerminalBridge = {
  setLine: SetLine;
  press: (key: string) => void;
  /** Mirrors the terminal line into the input. */
  onLineChange: ((line: string, cursor: number) => void) | null;
  /** Opens the on-screen keyboard; must run inside a tap handler. */
  focus: (() => void) | null;
  /** Scrolls the line above the keyboard; returns false when the input isn't focused. */
  reveal: (() => boolean) | null;
};

export const createBridge = (): TerminalBridge => ({
  setLine: () => {},
  press: () => {},
  onLineChange: null,
  focus: null,
  reveal: null,
});

/** Touch screens get the hidden input; desktops keep reading keys directly. */
export const isTouchDevice = (): boolean =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(pointer: coarse)").matches;
