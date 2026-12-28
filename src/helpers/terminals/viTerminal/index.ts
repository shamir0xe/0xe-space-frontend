import React from "react";
import TerminalModes from "./modes";
import Keys from "./keys";
import HistoryManager from "./history-manager";
import { isNumber, isSpace, writable, viWord, viDelete, viNextWordStart, viWordEnd } from "./vi-utils";

interface ViTerminalParams {
  secretRef: React.MutableRefObject<boolean>;
  ref: React.RefObject<HTMLElement>;
  cursorRef: React.RefObject<HTMLElement>;
  getFocus?: () => boolean;
  onClick?: (e?: KeyboardEvent) => void;
  onModeChange?: (mode: TerminalModes) => void;
  onLineEnd?: (line: string) => void;
  /** Called after every change of the line or the cursor (e.g. to mirror it into an input). */
  onLineChange?: (line: string, cursor: number) => void;
  /** Ctrl+C: called with the abandoned line, after the line was cleared. */
  onInterrupt?: (line: string) => void;
}

/** Marks the hidden touch input; its key events are handled by the input itself. */
export const TERMINAL_INPUT_ATTR = "data-terminal-input";

/** Replaces the whole line, e.g. with the text of the hidden touch input. */
export type SetLine = (text: string, cursor: number) => void;

/** Ctrl+C alone; Cmd+C (copy on macOS) and other combinations don't count. */
export const isInterruptKey = (e: KeyboardEvent): boolean =>
  !!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && e.key?.toLowerCase() === "c";

/** Selected text on the page or in a text field: Ctrl+C then copies it instead. */
const hasSelection = (): boolean => {
  if ((window.getSelection?.()?.toString() ?? "") !== "") return true;
  const el = document.activeElement;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.hasAttribute(TERMINAL_INPUT_ATTR)) return false;
    try {
      return el.selectionStart !== el.selectionEnd;
    } catch {
      return false; // inputs without a text selection (checkbox, ...)
    }
  }
  return false;
};

const ViTerminal = (
  params: ViTerminalParams,
): [() => void, (e: KeyboardEvent) => void, () => void, () => void, SetLine, () => void] => {
  const {
    secretRef,
    ref,
    cursorRef,
    getFocus = () => true,
    onClick = () => { },
    onModeChange = () => { },
    onLineEnd = () => { },
    onLineChange = () => { },
    onInterrupt = () => { },
  } = params;
  let mode = TerminalModes.INSERT;
  let line = "";
  let count = "";
  let cursorPos = 0;
  let internalMode = InternalModes.NORMAL;
  const historyManagers = [HistoryManager()];
  const chatHistoryPush = () => {
    historyManagers.push(HistoryManager());
  };
  const chatHistoryPop = () => {
    historyManagers.pop();
  };
  const topChatHistory = () => {
    return historyManagers[historyManagers.length - 1];
  };

  const updateLine = () => {
    if (cursorPos < 0) cursorPos = 0;
    if (cursorPos > line.length) cursorPos = line.length;
    if (cursorRef.current) cursorRef.current.style.left = `${cursorPos}ch`;
    if (ref.current) {
      if (secretRef.current) {
        ref.current.innerHTML = asterisk(line.length);
      } else {
        ref.current.innerHTML = stringToHtml(line);
        topChatHistory().update(line);
      }
    }
    onLineChange(line, cursorPos);
  };

  const asterisk = (len: number): string => {
    let res = "";
    for (let i = 0; i < len; i++) res += "*";
    return res;
  };

  const internalAction = (alterPos: number): void => {
    switch (internalMode) {
      case InternalModes.DELETE:
        [line, cursorPos] = viDelete(line, cursorPos, alterPos);
        break;
      case InternalModes.DELETE_INSERT:
        [line, cursorPos] = viDelete(line, cursorPos, alterPos);
        mode = TerminalModes.INSERT;
        onModeChange(mode);
        break;
      default:
        cursorPos = alterPos;
    }
    internalMode = InternalModes.NORMAL;
    count = "";
  };
  const changeTerminalMode = (alterMode: TerminalModes) => {
    mode = alterMode;
    onModeChange(mode);
    internalMode = InternalModes.NORMAL;
  };
  const setLine: SetLine = (text, cursor) => {
    if (!getFocus()) return;
    onClick();
    if (mode !== TerminalModes.INSERT) changeTerminalMode(TerminalModes.INSERT);
    line = text;
    cursorPos = cursor;
    updateLine();
  };

  // Like a shell's Ctrl+C: drop the line and any half-typed vi command, and
  // let the owner stop what is running. Works whoever has the focus.
  const interrupt = () => {
    const abandoned = line;
    line = "";
    cursorPos = 0;
    count = "";
    internalMode = InternalModes.NORMAL;
    if (mode !== TerminalModes.INSERT) changeTerminalMode(TerminalModes.INSERT);
    topChatHistory().discard();
    onInterrupt(abandoned);
    updateLine();
  };

  const onKeyPress = (e: KeyboardEvent) => {
    if (isInterruptKey(e) && !hasSelection()) {
      if (e.preventDefault) e.preventDefault();
      interrupt();
      return;
    }
    if (!getFocus()) return;
    const target = e.target as Element | null | undefined;
    if (target?.hasAttribute?.(TERMINAL_INPUT_ATTR)) return;
    onClick(e);
    // console.log(e);
    // console.log(line);
    if (e.key === Keys.ENTER) {
      // clear the line and execute the commands
      if (secretRef.current == false) topChatHistory().newline(line);
      onLineEnd(line);
      line = "";
      cursorPos = 0;
      internalMode = InternalModes.NORMAL;
      updateLine();
      return;
    }
    switch (mode) {
      case TerminalModes.INSERT: {
        if (e.key === Keys.ESCAPE) {
          // chaning temrinal mode
          changeTerminalMode(TerminalModes.NORMAL);
          cursorPos -= 1;
        } else if (e.key === Keys.BACKSPACE) {
          line =
            line.slice(0, cursorPos - 1) + line.slice(cursorPos, line.length);
          cursorPos -= 1;
        } else if (e.key === Keys.ARROW_LEFT) {
          cursorPos -= 1;
        } else if (e.key === Keys.ARROW_RIGHT) {
          cursorPos += 1;
        } else if (e.key === Keys.ARROW_UP || e.key === Keys.ARROW_DOWN) {
          // command history, like a shell
          line = topChatHistory().stepHistory(e.key === Keys.ARROW_UP ? -1 : +1);
          cursorPos = line.length;
        } else if (writable(e.key)) {
          line = line.slice(0, cursorPos) + e.key + line.slice(cursorPos);
          cursorPos += 1;
        }
        updateLine();
        break;
      }
      case TerminalModes.NORMAL: {
        const castedCount = Number(count);
        const cnt = isNaN(castedCount) || castedCount == 0 ? 1 : castedCount;
        const lowerCasedKey = e.key.toLowerCase();
        if (internalMode === InternalModes.REPLACE) {
          // replace mode have been activated, so do replace stuff
          if (writable(e.key)) {
            line =
              line.slice(0, cursorPos) +
              e.key +
              line.slice(cursorPos + 1, line.length);
            internalMode = InternalModes.NORMAL;
          }
        } else if (e.key === Keys.i.toUpperCase()) {
          // [I]: go to the begining of the line, then Insert
          cursorPos = 0;
          changeTerminalMode(TerminalModes.INSERT);
        } else if (lowerCasedKey === Keys.i) {
          // [i]
          changeTerminalMode(TerminalModes.INSERT);
        } else if (e.key === Keys.a.toUpperCase()) {
          // [A]: go to the end, then Insert
          cursorPos = line.length;
          changeTerminalMode(TerminalModes.INSERT);
        } else if (lowerCasedKey === Keys.a) {
          // [a]
          changeTerminalMode(TerminalModes.INSERT);
          cursorPos += 1;
        } else if (lowerCasedKey === Keys.b) {
          // [b/B]
          internalAction(viWord(line, cursorPos, -cnt));
        } else if (lowerCasedKey === Keys.e) {
          // [e/E]: to the end of the word. The motion is inclusive, so an
          // operator (de, ce) also takes the letter it lands on.
          const end = viWord(line, cursorPos, cnt);
          internalAction(
            internalMode === InternalModes.NORMAL ? end : Math.min(end + 1, line.length),
          );
        } else if (lowerCasedKey === Keys.w) {
          // [w/W]: an operator (dw) reaches the end of the line after the last
          // word; the motion alone stops on the last character, as in vi.
          // cw in a word works like ce: the space after the word is kept.
          let alterPos =
            internalMode === InternalModes.DELETE_INSERT && line[cursorPos] && !isSpace(line[cursorPos])
              ? viWordEnd(line, cursorPos, cnt)
              : viNextWordStart(line, cursorPos, cnt);
          if (internalMode === InternalModes.NORMAL) alterPos = Math.min(alterPos, line.length - 1);
          internalAction(alterPos);
        } else if (lowerCasedKey === Keys.h || e.key === Keys.ARROW_LEFT) {
          // [h/H]
          internalAction(cursorPos - cnt);
        } else if (lowerCasedKey === Keys.l || e.key === Keys.ARROW_RIGHT) {
          // [l/L]
          internalAction(cursorPos + cnt);
        } else if (lowerCasedKey === Keys.x) {
          // [x/X]
          [line, cursorPos] = viDelete(line, cursorPos, cursorPos + cnt);
        } else if ((e.ctrlKey || e.metaKey) && lowerCasedKey == Keys.r) {
          // redo
          if (e.preventDefault) e.preventDefault();
          line = topChatHistory().redo();
        } else if (lowerCasedKey === Keys.r) {
          // [r/R]
          internalMode = InternalModes.REPLACE;
        } else if (lowerCasedKey === Keys.d) {
          // [d/D]
          if (internalMode === InternalModes.DELETE) {
            line = "";
            cursorPos = 0;
            internalMode = InternalModes.NORMAL;
          } else {
            internalMode = InternalModes.DELETE;
          }
        } else if (lowerCasedKey === Keys.c) {
          // [c/C]
          internalMode = InternalModes.DELETE_INSERT;
        } else if (lowerCasedKey === Keys.HAT || e.key === Keys.ZERO) {
          // [^/0]: go to beining of the line
          internalAction(0);
        } else if (lowerCasedKey === Keys.DOLLOR) {
          // [$]: go to the end of the line
          internalAction(line.length);
        } else if (lowerCasedKey === Keys.PERCENTAGE) {
          // [%]: match the paranthesis/bracket/...
          // TODO
        } else if (lowerCasedKey === Keys.FORWARD_SLASH) {
          // [/]: search the upcomming word
          // TODO
        } else if (isNumber(e.key)) {
          // it's a number
          count += e.key;
        } else if (lowerCasedKey === Keys.j || e.key === Keys.ARROW_DOWN) {
          line = topChatHistory().stepHistory(+1);
        } else if (lowerCasedKey === Keys.k || e.key === Keys.ARROW_UP) {
          line = topChatHistory().stepHistory(-1);
        } else if (e.key === Keys.u) {
          // undo
          line = topChatHistory().undo();
        }
        updateLine();
        break;
      }
      default:
        break;
    }
  };
  const setup = () => {
    document.addEventListener("keydown", onKeyPress);
  };
  const closure = () => {
    document.removeEventListener("keydown", onKeyPress);
  };
  closure();
  setup();
  return [closure, onKeyPress, chatHistoryPush, chatHistoryPop, setLine, interrupt];
};

const HTML_ESCAPES: Record<string, string> = {
  " ": "&nbsp;",
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
};

// The line is rendered with innerHTML, so typed or pasted markup is escaped.
const stringToHtml = (str: string): string => {
  let html = "";
  for (const ch of str) {
    html += HTML_ESCAPES[ch] ?? ch;
  }
  return html;
};

const InternalModes = {
  NORMAL: "normal",
  REPLACE: "replace",
  DELETE: "delete",
  DELETE_INSERT: "deleteInsert",
};

export default ViTerminal;
