import { TERMINAL_INPUT_ATTR } from "@/helpers/terminals/viTerminal";
import Keys from "@/helpers/terminals/viTerminal/keys";
import React, { useEffect, useRef, useState } from "react";
import {
  HEADER_SPACE,
  isTouchDevice,
  keyboardChange,
  scrollNeeded,
  TerminalBridge,
} from "./terminalBridge";

const ARROWS: Array<[string, string, string]> = [
  [Keys.ARROW_LEFT, "←", "Move left"],
  [Keys.ARROW_UP, "↑", "Previous command"],
  [Keys.ARROW_DOWN, "↓", "Next command"],
  [Keys.ARROW_RIGHT, "→", "Move right"],
];

// Height of the arrow bar under the line plus a small gap, kept free above the keyboard.
const BAR_SPACE = 56;
// The keyboard resizes the viewport in several steps (opening, suggestion row).
const RESIZE_SETTLE_MS = 150;
// Automatic scrolls wait this long after the user's own scrolling.
const USER_SCROLL_GRACE_MS = 1000;

type MobileInputProps = {
  bridge: React.MutableRefObject<TerminalBridge>;
  secretRef: React.MutableRefObject<boolean>;
  getFocus: () => boolean;
  /** Reports whether the input (and so the keyboard) is active. */
  onFocusChange?: (focused: boolean) => void;
};

/**
 * A transparent input over the current terminal line. Phones only open their
 * keyboard for a focused text field, and their keyboards type whole words
 * (autocorrect, swipe, IME composition) instead of sending usable key events.
 * So the input's text is the source of truth and is copied into the terminal
 * line on every change; keys the terminal changes itself are mirrored back.
 */
const MobileInput = ({ bridge, secretRef, getFocus, onFocusChange }: MobileInputProps) => {
  const [enabled] = useState(isTouchDevice);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enabled) return;
    const b = bridge.current;

    const isActive = () => {
      const input = inputRef.current;
      return input !== null && document.activeElement === input;
    };

    const reveal = (): boolean => {
      const input = inputRef.current;
      if (!input || !isActive()) return false;
      const vv = window.visualViewport;
      const top = vv ? vv.offsetTop : 0;
      const view = { top, bottom: top + (vv ? vv.height : window.innerHeight) };
      const delta = scrollNeeded(input.getBoundingClientRect(), view, BAR_SPACE, HEADER_SPACE);
      if (delta !== 0) window.scrollBy(0, delta);
      return true;
    };

    b.onLineChange = (line, cursor) => {
      const input = inputRef.current;
      if (!input) return;
      const type = secretRef.current ? "password" : "text";
      if (input.type !== type) input.type = type;
      // Only write when different, so an ongoing IME composition isn't broken.
      if (input.value !== line) input.value = line;
      if (isActive() && (input.selectionStart !== cursor || input.selectionEnd !== cursor)) {
        input.setSelectionRange(cursor, cursor);
      }
    };
    b.focus = () => {
      if (getFocus()) inputRef.current?.focus();
    };
    b.reveal = reveal;

    // The visible area also changes while the user scrolls (the address bar
    // shows and hides), so only a keyboard opening scrolls the line into view,
    // and never right after the user's own scrolling.
    let userScrolledAt = 0;
    const onUserScroll = () => {
      userScrolledAt = Date.now();
    };
    const userIsScrolling = () => Date.now() - userScrolledAt < USER_SCROLL_GRACE_MS;

    const vv = window.visualViewport;
    const size = () => ({ width: vv?.width ?? 0, height: vv?.height ?? 0 });
    let settled = size();
    let settle: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      clearTimeout(settle);
      settle = setTimeout(() => {
        const now = size();
        const change = keyboardChange(settled, now);
        settled = now;
        if (change === "opened" && !userIsScrolling()) {
          reveal();
        } else if (change === "closed" && isActive()) {
          // Android's back button hides the keyboard but keeps the focus.
          inputRef.current?.blur();
        }
      }, RESIZE_SETTLE_MS);
    };
    vv?.addEventListener("resize", onResize);
    window.addEventListener("touchmove", onUserScroll, { passive: true });
    window.addEventListener("wheel", onUserScroll, { passive: true });

    return () => {
      b.onLineChange = null;
      b.focus = null;
      b.reveal = null;
      clearTimeout(settle);
      vv?.removeEventListener("resize", onResize);
      window.removeEventListener("touchmove", onUserScroll);
      window.removeEventListener("wheel", onUserScroll);
    };
  }, [enabled, bridge, secretRef, getFocus]);

  if (!enabled) return null;

  const syncFromInput = () => {
    const input = inputRef.current;
    if (!input) return;
    bridge.current.setLine(input.value, input.selectionStart ?? input.value.length);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === Keys.ENTER) {
      e.preventDefault();
      bridge.current.press(Keys.ENTER);
    } else if (e.key === Keys.ARROW_UP || e.key === Keys.ARROW_DOWN || e.key === Keys.TAB) {
      // A hardware keyboard on a tablet: step through the history, complete a command.
      e.preventDefault();
      bridge.current.press(e.key);
    }
  };

  return (
    <input
        ref={inputRef}
        {...{ [TERMINAL_INPUT_ATTR]: "" }}
        type="text"
        aria-label="Terminal input"
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="send"
        className="absolute inset-0 w-full h-full opacity-0 bg-transparent text-transparent border-0 outline-none p-0"
        // 16px stops iOS from zooming in on focus.
        style={{ fontSize: "16px", caretColor: "transparent" }}
        onInput={syncFromInput}
        // Caret moves (long-press, hardware arrows) don't fire input events.
        onSelect={syncFromInput}
        onKeyDown={onKeyDown}
        onFocus={() => {
          onFocusChange?.(true);
          // Wait for the keyboard to slide in before scrolling.
          setTimeout(() => bridge.current.reveal?.(), 300);
        }}
        onBlur={() => onFocusChange?.(false)}
      />
  );
};

/**
 * Tab, the arrow keys and Ctrl+C, which phone keyboards lack, shown under the current line while typing.
 * It is part of the page, not pinned to the keyboard: pinning needs the
 * visual viewport, whose updates lag on phones and made the bar flicker.
 */
export const ArrowBar = ({ bridge }: { bridge: React.MutableRefObject<TerminalBridge> }) => (
  <div role="toolbar" aria-label="Terminal keys" className="flex gap-2 mt-2">
    <button
      type="button"
      aria-label="Complete the command (Tab)"
      className="min-w-11 px-3 py-1.5 rounded bg-gray-700 active:bg-gray-500 text-white text-base leading-none font-mono"
      // Don't take the focus from the input, or the keyboard closes.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => bridge.current.press(Keys.TAB)}
    >
      Tab
    </button>
    {ARROWS.map(([key, label, title]) => (
      <button
        key={key}
        type="button"
        aria-label={title}
        className="min-w-11 px-3 py-1.5 rounded bg-gray-700 active:bg-gray-500 text-white text-lg leading-none"
        // Don't take the focus from the input, or the keyboard closes.
        onPointerDown={(e) => e.preventDefault()}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => bridge.current.press(key)}
      >
        {label}
      </button>
    ))}
    <button
      type="button"
      aria-label="Cancel (Ctrl+C)"
      className="min-w-11 px-3 py-1.5 rounded bg-gray-700 active:bg-gray-500 text-white text-base leading-none font-mono"
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={() => bridge.current.interrupt()}
    >
      ^C
    </button>
  </div>
);

export default MobileInput;
