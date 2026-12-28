import { TERMINAL_INPUT_ATTR } from "@/helpers/terminals/viTerminal";
import Keys from "@/helpers/terminals/viTerminal/keys";
import React, { useEffect, useRef, useState } from "react";
import { isTouchDevice, scrollNeeded, TerminalBridge } from "./terminalBridge";

const ARROWS: Array<[string, string, string]> = [
  [Keys.ARROW_LEFT, "←", "Move left"],
  [Keys.ARROW_RIGHT, "→", "Move right"],
  [Keys.ARROW_UP, "↑", "Previous command"],
  [Keys.ARROW_DOWN, "↓", "Next command"],
];

// Height of the arrow bar plus a small gap, kept free above the keyboard.
const BAR_SPACE = 56;
// The keyboard resizes the viewport in several steps (opening, suggestion row).
const RESIZE_SETTLE_MS = 150;

type MobileInputProps = {
  bridge: React.MutableRefObject<TerminalBridge>;
  secretRef: React.MutableRefObject<boolean>;
  getFocus: () => boolean;
};

/**
 * A transparent input over the current terminal line. Phones only open their
 * keyboard for a focused text field, and their keyboards type whole words
 * (autocorrect, swipe, IME composition) instead of sending usable key events.
 * So the input's text is the source of truth and is copied into the terminal
 * line on every change; keys the terminal changes itself are mirrored back.
 */
const MobileInput = ({ bridge, secretRef, getFocus }: MobileInputProps) => {
  const [enabled] = useState(isTouchDevice);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const frame = useRef(0);

  // Pins the arrow bar to the top of the keyboard. It writes the style directly,
  // at most once per frame: going through React state lagged behind scrolling.
  const placeBar = () => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const bar = barRef.current;
      const vv = window.visualViewport;
      if (!bar || !vv) return;
      bar.style.bottom = "auto";
      bar.style.top = `${vv.offsetTop + vv.height}px`;
      bar.style.transform = "translateY(-100%)";
    });
  };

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
      const delta = scrollNeeded(input.getBoundingClientRect(), view, BAR_SPACE);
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

    // Keep the arrow bar on top of the keyboard, and the line above both once
    // the keyboard has stopped changing size.
    const vv = window.visualViewport;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const onResize = () => {
      placeBar();
      clearTimeout(settle);
      settle = setTimeout(reveal, RESIZE_SETTLE_MS);
    };
    vv?.addEventListener("resize", onResize);
    vv?.addEventListener("scroll", placeBar);

    return () => {
      b.onLineChange = null;
      b.focus = null;
      b.reveal = null;
      clearTimeout(settle);
      cancelAnimationFrame(frame.current);
      vv?.removeEventListener("resize", onResize);
      vv?.removeEventListener("scroll", placeBar);
    };
  }, [enabled, bridge, secretRef, getFocus]);

  // Place the bar as soon as it appears.
  useEffect(() => {
    if (focused) placeBar();
  }, [focused]);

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
    } else if (e.key === Keys.ARROW_UP || e.key === Keys.ARROW_DOWN) {
      // A hardware keyboard on a tablet: step through the history.
      e.preventDefault();
      bridge.current.press(e.key);
    }
  };

  return (
    <>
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
          setFocused(true);
          // Wait for the keyboard to slide in before scrolling.
          setTimeout(() => bridge.current.reveal?.(), 300);
        }}
        onBlur={() => setFocused(false)}
      />
      {focused && (
        <div
          ref={barRef}
          role="toolbar"
          aria-label="Terminal keys"
          className="fixed bottom-0 left-0 right-0 z-50 flex justify-center gap-2 px-2 py-1.5 bg-gray-900/95 border-t border-gray-700"
        >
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
        </div>
      )}
    </>
  );
};

export default MobileInput;
