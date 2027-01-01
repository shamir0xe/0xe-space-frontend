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
  /** Called instead of onClick when the touch input replaces the line. */
  onSetLine?: () => void;
  onModeChange?: (mode: TerminalModes) => void;
  onLineEnd?: (line: string) => void;
  /** Called after every change of the line or the cursor (e.g. to mirror it into an input). */
  onLineChange?: (line: string, cursor: number) => void;
  /** Ctrl+C: called with the abandoned line, after the line was cleared. */
  onInterrupt?: (line: string) => void;
  /** Tab in insert mode: the line and cursor to put in its place, or null to leave it. */
  onComplete?: (line: string, cursor: number) => { line: string; cursor: number } | null;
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
    onSetLine = () => { },
    onModeChange = () => { },
    onLineEnd = () => { },
    onLineChange = () => { },
    onInterrupt = () => { },
    onComplete = () => null,
  } = params;
  let mode = TerminalModes.INSERT;
  let line = "";
  let count = "";
  let cursorPos = 0;
  let internalMode = InternalModes.NORMAL;
  // Visual mode: the selection runs from anchor to the cursor, both included.
  let anchor = 0;
  // What d, c, x and y took last; p and P paste it.
  let register = "";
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

  /** The on-screen box of the line's i-th character, or null if it has none (e.g. no layout). */
  const charBox = (i: number): DOMRect | null => {
    if (!ref.current || i < 0 || i >= line.length) return null;
    const walker = document.createTreeWalker(ref.current, NodeFilter.SHOW_TEXT);
    let rest = i;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const len = node.textContent?.length ?? 0;
      if (rest < len) {
        const range = document.createRange();
        range.setStart(node, rest);
        range.setEnd(node, rest + 1);
        const box = range.getBoundingClientRect?.();
        return box && box.height > 0 ? box : null;
      }
      rest -= len;
    }
    return null;
  };

  /**
   * Monospace ASCII lines put the cursor at cursorPos ch. Other scripts (Persian)
   * are drawn by a fallback font, right to left and joined, so the cursor is put
   * on the character's real box: covering it as a block, or as a bar at its
   * start (the right side of a right-to-left letter).
   */
  const placeCursor = () => {
    const cursor = cursorRef.current;
    if (!cursor) return;
    cursor.style.width = "";
    cursor.style.left = `${cursorPos}ch`;
    if (secretRef.current || ASCII_LINE.test(line) || !ref.current) return;
    const origin = (cursor.offsetParent ?? ref.current).getBoundingClientRect().left;
    const atEnd = cursorPos >= line.length;
    const i = atEnd ? line.length - 1 : cursorPos;
    const box = charBox(i);
    if (!box) return;
    const rtl = RTL_CHAR.test(line[i]);
    if (atEnd) {
      // After the last character: on its far side.
      cursor.style.left = `${(rtl ? box.left : box.right) - origin}px`;
    } else if (mode === TerminalModes.INSERT) {
      cursor.style.left = `${(rtl ? box.right - 2 : box.left) - origin}px`;
    } else {
      cursor.style.left = `${box.left - origin}px`;
      if (box.width > 0) cursor.style.width = `${box.width}px`;
    }
  };

  const updateLine = () => {
    if (cursorPos < 0) cursorPos = 0;
    if (cursorPos > line.length) cursorPos = line.length;
    if (ref.current) {
      if (secretRef.current) {
        ref.current.innerHTML = asterisk(line.length);
      } else {
        const [start, end] = selection();
        ref.current.innerHTML =
          end > start
            ? stringToHtml(line.slice(0, start)) +
              `<span ${VI_SELECTION_ATTR}>${stringToHtml(line.slice(start, end))}</span>` +
              stringToHtml(line.slice(end))
            : stringToHtml(line);
        topChatHistory().update(line);
      }
    }
    // After the line is drawn, so the characters can be measured.
    placeCursor();
    onLineChange(line, cursorPos);
  };

  /** The selected range [start, end) in visual mode, else an empty one. */
  const selection = (): [number, number] => {
    if (mode !== TerminalModes.VISUAL) return [0, 0];
    const start = Math.min(anchor, cursorPos);
    const end = Math.min(Math.max(anchor, cursorPos) + 1, line.length);
    return [start, Math.max(start, end)];
  };

  /** Removes [from, to) from the line into the register. */
  const cut = (from: number, to: number) => {
    if (from > to) [from, to] = [to, from];
    if (to > from) register = line.slice(from, to);
    [line, cursorPos] = viDelete(line, from, to);
  };

  const asterisk = (len: number): string => {
    let res = "";
    for (let i = 0; i < len; i++) res += "*";
    return res;
  };

  const internalAction = (alterPos: number): void => {
    switch (internalMode) {
      case InternalModes.DELETE:
        cut(cursorPos, alterPos);
        break;
      case InternalModes.DELETE_INSERT:
        cut(cursorPos, alterPos);
        mode = TerminalModes.INSERT;
        onModeChange(mode);
        break;
      case InternalModes.YANK:
        if (alterPos !== cursorPos) {
          register = line.slice(Math.min(cursorPos, alterPos), Math.max(cursorPos, alterPos));
        }
        cursorPos = Math.min(cursorPos, alterPos);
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
    onSetLine();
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
      if (mode === TerminalModes.VISUAL) changeTerminalMode(TerminalModes.NORMAL);
      line = "";
      cursorPos = 0;
      internalMode = InternalModes.NORMAL;
      updateLine();
      return;
    }
    if (e.key === Keys.TAB) {
      // The terminal has the keys: Tab completes instead of moving the focus.
      if (e.preventDefault) e.preventDefault();
      if (mode !== TerminalModes.INSERT || secretRef.current) return;
      const done = onComplete(line, cursorPos);
      if (done) {
        line = done.line;
        cursorPos = done.cursor;
        updateLine();
      }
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
          cut(cursorPos, Math.min(cursorPos + cnt, line.length));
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
            if (line) register = line;
            line = "";
            cursorPos = 0;
            internalMode = InternalModes.NORMAL;
          } else {
            internalMode = InternalModes.DELETE;
          }
        } else if (lowerCasedKey === Keys.c) {
          // [c/C]
          internalMode = InternalModes.DELETE_INSERT;
        } else if (e.key === Keys.v) {
          // [v]: select from here with the motions
          anchor = Math.min(cursorPos, Math.max(line.length - 1, 0));
          cursorPos = anchor;
          changeTerminalMode(TerminalModes.VISUAL);
          count = "";
        } else if (e.key === Keys.y) {
          // [y]: copy with a motion (yw, ye, y$); yy copies the line
          if (internalMode === InternalModes.YANK) {
            register = line;
            internalMode = InternalModes.NORMAL;
            count = "";
          } else {
            internalMode = InternalModes.YANK;
          }
        } else if (lowerCasedKey === Keys.p) {
          // [p/P]: paste after / before the cursor
          if (register) {
            const at = e.key === Keys.p && line.length > 0 ? cursorPos + 1 : cursorPos;
            const text = register.repeat(cnt);
            line = line.slice(0, at) + text + line.slice(at);
            cursorPos = at + text.length - 1;
          }
          count = "";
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
      case TerminalModes.VISUAL: {
        const castedCount = Number(count);
        const cnt = isNaN(castedCount) || castedCount == 0 ? 1 : castedCount;
        const key = e.key.toLowerCase();
        const last = Math.max(line.length - 1, 0);
        const [start, end] = selection();
        let target: number | null = null;
        if (e.key === Keys.ESCAPE || e.key === Keys.v) {
          changeTerminalMode(TerminalModes.NORMAL);
        } else if (key === Keys.d || key === Keys.x) {
          cut(start, end);
          cursorPos = Math.min(cursorPos, Math.max(line.length - 1, 0));
          changeTerminalMode(TerminalModes.NORMAL);
        } else if (key === Keys.c) {
          cut(start, end);
          changeTerminalMode(TerminalModes.INSERT);
        } else if (key === Keys.y) {
          if (end > start) register = line.slice(start, end);
          cursorPos = start;
          changeTerminalMode(TerminalModes.NORMAL);
        } else if (isNumber(e.key) && !(e.key === Keys.ZERO && count === "")) {
          count += e.key;
          break;
        } else if (key === Keys.h || e.key === Keys.ARROW_LEFT) {
          target = cursorPos - cnt;
        } else if (key === Keys.l || e.key === Keys.ARROW_RIGHT) {
          target = cursorPos + cnt;
        } else if (key === Keys.w) {
          target = viNextWordStart(line, cursorPos, cnt);
        } else if (key === Keys.b) {
          target = viWord(line, cursorPos, -cnt);
        } else if (key === Keys.e) {
          target = viWord(line, cursorPos, cnt);
        } else if (key === Keys.HAT || e.key === Keys.ZERO) {
          target = 0;
        } else if (key === Keys.DOLLOR) {
          target = last;
        }
        if (target !== null) cursorPos = Math.max(0, Math.min(target, last));
        count = "";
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

/** Lines the monospace font draws alone, one ch per character. */
const ASCII_LINE = /^[\x20-\x7e]*$/;
/** Right-to-left scripts: Hebrew, Arabic and Persian, and their presentation forms. */
const RTL_CHAR = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufefc]/;

/** Marks the selected text of visual mode in the rendered line. */
export const VI_SELECTION_ATTR = "data-vi-selection";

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
  YANK: "yank",
};

export default ViTerminal;
