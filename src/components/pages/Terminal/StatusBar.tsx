import React from "react";
import TerminalModes from "@/helpers/terminals/viTerminal/modes";

const MODE_COLORS: Record<TerminalModes, string> = {
  [TerminalModes.INSERT]: "bg-emerald-400",
  [TerminalModes.NORMAL]: "bg-sky-400",
  [TerminalModes.VISUAL]: "bg-amber-400",
};

// The bar's height plus a gap: the terminal line is kept above it.
export const STATUS_BAR_SPACE = 24 + 16;

type StatusBarProps = {
  mode: TerminalModes;
  /** The terminal has the keyboard; otherwise (an editor has it) the bar is dimmed. */
  active: boolean;
  /** Where we are, e.g. "terminal" or "lobby/devs". */
  label: string;
  username: string;
  /** Filled with "line:column" by the engine on every cursor move. */
  positionRef?: React.RefObject<HTMLSpanElement>;
};

/** A Neovim-like status line pinned to the bottom of the window. */
const StatusBar = ({ mode, active, label, username, positionRef }: StatusBarProps) => (
  <footer
    role="status"
    aria-label={`${mode.toLowerCase()} mode`}
    className="fixed bottom-0 inset-x-0 z-10 pointer-events-none"
  >
    <div
      className={`mx-auto max-w-4xl h-6 flex items-stretch text-xs leading-6 font-[family-name:var(--code-font)] bg-gray-800/95 text-gray-300 backdrop-blur-sm ${active ? "" : "opacity-50"}`}
    >
      <span className={`px-2 font-bold text-gray-900 ${MODE_COLORS[mode]}`}>{mode}</span>
      <span className="px-3 bg-gray-700 text-gray-200">{label}</span>
      <span className="flex-1" />
      <span className="px-3 truncate">@{username}</span>
      <span className="px-3 bg-gray-700 tabular-nums" ref={positionRef}>
        1:1
      </span>
    </div>
  </footer>
);

export default StatusBar;
