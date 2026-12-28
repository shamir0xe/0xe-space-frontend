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

type Span = { top: number; bottom: number };

/**
 * How far to scroll so the line is visible above the keyboard (positive: down,
 * negative: up), or 0 when it already is: scrolling a visible line only makes
 * the page fight the browser's own scroll-into-view and jump while typing.
 * `line` and `view` are in viewport coordinates; `below` is kept free under the
 * line (the arrow bar) and `above` above it.
 */
export const scrollNeeded = (line: Span, view: Span, below: number, above = 8): number => {
  if (line.bottom + below > view.bottom) return line.bottom + below - view.bottom;
  if (line.top - above < view.top) return line.top - above - view.top;
  return 0;
};
