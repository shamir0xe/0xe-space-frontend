import { useEffect, useRef, useState } from "react";
import Console from "@/helpers/terminals/viTerminal";
import TerminalModes from "@/helpers/terminals/viTerminal/modes";
import { useCursor } from "@/components/CursorContext";
import { createBridge, isTouchDevice, keepLineVisible, TerminalBridge } from "./terminalBridge";
import { STATUS_BAR_SPACE } from "./StatusBar";

export type TerminalHandlers = {
  /** Enter: the typed line. */
  onLineEnd: (line: string) => void;
  /** Ctrl+C: the abandoned line, already cleared. */
  onInterrupt?: (line: string) => void;
  /** Tab: the completed line and cursor, or null to leave the line alone. */
  onComplete?: (line: string, cursor: number) => { line: string; cursor: number } | null;
};

export type TerminalEngine = {
  press: (e: KeyboardEvent) => void;
  /** A separate ↑/↓ history, e.g. for the answers of an interactive command. */
  chatHistoryPush: () => void;
  chatHistoryPop: () => void;
  interrupt: () => void;
};

/**
 * Runs the vi terminal engine for a page: it reads keys from the document
 * (and the touch input through the bridge) and renders into terminalRef and
 * cursorRef, which the page passes to <Terminal>. The handlers may change on
 * every render; the latest ones are called.
 */
const useTerminalEngine = (handlers: TerminalHandlers) => {
  const terminalRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  /** The status bar's "line:column", written directly so typing doesn't re-render the page. */
  const positionRef = useRef<HTMLSpanElement>(null);
  const secretRef = useRef<boolean>(false);
  const bridge = useRef<TerminalBridge>(createBridge());
  const engine = useRef<TerminalEngine | null>(null);
  const [animation, setAnimation] = useState<boolean>(true);
  const [mode, setMode] = useState<TerminalModes>(TerminalModes.INSERT);
  const { getFocus } = useCursor();

  const handlersRef = useRef(handlers);
  handlersRef.current = handlers;
  const getFocusRef = useRef(getFocus);
  getFocusRef.current = getFocus;

  /** Keeps the line in view, above the on-screen keyboard when it's open. */
  const showLine = useRef(() => {
    if (bridge.current.reveal?.()) return;
    // Desktops have the status bar at the bottom (phones don't show it).
    keepLineVisible(terminalRef.current, isTouchDevice() ? undefined : STATUS_BAR_SPACE);
  }).current;

  useEffect(() => {
    let animationTimeout: ReturnType<typeof setTimeout> | undefined;
    const delayAnimation = () => {
      setAnimation(false);
      clearTimeout(animationTimeout);
      animationTimeout = setTimeout(() => setAnimation(true), 200);
    };
    const [closure, press, chatHistoryPush, chatHistoryPop, setLine, interrupt] = Console({
      secretRef,
      ref: terminalRef,
      cursorRef,
      onClick: () => {
        showLine();
        delayAnimation();
      },
      // No scrolling here: the browser already keeps the focused input's caret in
      // view, and a second scroll per key makes the page jump on phones.
      onSetLine: delayAnimation,
      getFocus: () => getFocusRef.current(),
      onModeChange: setMode,
      onLineChange: (line, cursor) => {
        if (positionRef.current) positionRef.current.textContent = `1:${cursor + 1}`;
        bridge.current.onLineChange?.(line, cursor);
      },
      onLineEnd: (line) => handlersRef.current.onLineEnd(line),
      onInterrupt: (line) => handlersRef.current.onInterrupt?.(line),
      onComplete: (line, cursor) => handlersRef.current.onComplete?.(line, cursor) ?? null,
    });
    bridge.current.setLine = setLine;
    bridge.current.press = (key) => press({ key } as KeyboardEvent);
    bridge.current.interrupt = interrupt;
    engine.current = { press, chatHistoryPush, chatHistoryPop, interrupt };
    return () => {
      clearTimeout(animationTimeout);
      engine.current = null;
      closure();
    };
  }, [showLine]);

  return {
    terminalRef, cursorRef, positionRef, secretRef, bridge, engine, animation, mode, showLine, getFocus,
  };
};

export default useTerminalEngine;
