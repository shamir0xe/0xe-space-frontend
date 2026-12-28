import { SetLine } from "@/helpers/terminals/viTerminal";

/**
 * Connects the terminal engine (ViTerminal) with the hidden touch input. Home
 * fills in setLine/press; MobileInput fills in the rest while it is mounted.
 */
export type TerminalBridge = {
  setLine: SetLine;
  press: (key: string) => void;
  /** Ctrl+C: cancels the line and whatever command is running. */
  interrupt: () => void;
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
  interrupt: () => {},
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

type ViewSize = { width: number; height: number };

// Address bars change the visible height by roughly 50-100px; keyboards by far more.
export const KEYBOARD_THRESHOLD = 120;

/**
 * Classifies a settled change of the visible area: "opened" or "closed" for the
 * on-screen keyboard, or null for anything else (the address bar showing or
 * hiding while the user scrolls, or a rotation, which also changes the width).
 */
export const keyboardChange = (
  before: ViewSize,
  after: ViewSize,
  threshold = KEYBOARD_THRESHOLD,
): "opened" | "closed" | null => {
  if (Math.abs(after.width - before.width) > 1) return null;
  const delta = after.height - before.height;
  if (delta <= -threshold) return "opened";
  if (delta >= threshold) return "closed";
  return null;
};

// The sticky, see-through page header (Header's h-12) plus a small gap.
export const HEADER_SPACE = 48 + 8;

/**
 * Scrolls just enough to show the terminal line below the sticky header and
 * above the bottom edge, and not at all when it's already visible. (Jumping to
 * the page bottom on every key pushed the line under the header on phones,
 * where a short page can still scroll by the address bar's height.)
 */
export const keepLineVisible = (line: Element | null, below = 24): void => {
  if (!line) return;
  const vv = window.visualViewport;
  const top = vv ? vv.offsetTop : 0;
  const view = { top, bottom: top + (vv ? vv.height : window.innerHeight) };
  const delta = scrollNeeded(line.getBoundingClientRect(), view, below, HEADER_SPACE);
  if (delta !== 0) window.scrollBy(0, delta);
};
