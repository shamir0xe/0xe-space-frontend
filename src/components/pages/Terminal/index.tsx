import classes from "./terminal.module.css";
import React, { useEffect, useState } from "react";
import { appendConditionalClass } from "@/helpers/utils";
import { useAuth } from "@/components/AuthContext";
import MobileInput, { ArrowBar } from "./MobileInput";
import { isTouchDevice, TerminalBridge } from "./terminalBridge";
import TerminalModes from "@/helpers/terminals/viTerminal/modes";

const MODE_COLORS: Record<TerminalModes, string> = {
  [TerminalModes.INSERT]: "text-emerald-400",
  [TerminalModes.NORMAL]: "text-sky-400",
  [TerminalModes.VISUAL]: "text-amber-400",
};

/** Vim's "-- INSERT --" line. Phones type in insert mode only, so they don't get it. */
export const ModeLine = ({ mode }: { mode: TerminalModes }) => (
  <div role="status" aria-label={`${mode.toLowerCase()} mode`} className={`${classes.ModeLine} ${MODE_COLORS[mode]}`}>
    -- {mode} --
  </div>
);

type CommandResponseType = {
  command: string;
  response: JSX.Element;
};

const CommandResponse = (props: CommandResponseType) => {
  return (
    <div>
      <div className={classes.Terminal}>
        <div className={classes.Leading}>&gt;&nbsp;</div>
        <div className={classes.Wrapper}>
          <div className={classes.CurrentLine}>{props.command}</div>
        </div>
      </div>
      <div className={classes.Response}>{props.response}</div>
    </div>
  );
};

type TerminalResponseType = {
  commands: string[];
  responses: JSX.Element[];
  containerRef: React.RefObject<HTMLElement>;
  terminal: React.RefObject<HTMLDivElement>;
  cursor: React.RefObject<HTMLDivElement>;
  showLeading: boolean;
  cursorStatus: boolean;
  bridge: React.MutableRefObject<TerminalBridge>;
  secretRef: React.MutableRefObject<boolean>;
  getFocus: () => boolean;
  /** Rendered before the command history, e.g. a lobby's messages. */
  children?: React.ReactNode;
  /** Rendered right above the prompt, e.g. new lobby messages ("you have mail"). */
  notice?: React.ReactNode;
  /** The vi mode: shapes the cursor; the mode line shows while showMode is set. */
  mode?: TerminalModes;
  showMode?: boolean;
};

const Terminal = (props: TerminalResponseType) => {
  const [usernameWidth, setUsernameWidth] = useState<string>("w-[5ch]");
  const [typing, setTyping] = useState(false);
  const [touch] = useState(isTouchDevice);
  const { user } = useAuth();

  useEffect(() => {
    setUsernameWidth(`w-[${user.username.length}ch]`);
  }, [user]);
  const renderHistory = () => {
    return props.commands.map((command, index) => (
      <CommandResponse
        key={`cmdres#${index}`}
        command={command}
        response={props.responses[index]}
      />
    ));
  };
  return (
    <section
      className={`relative my-12 mx-auto w-full px-3 sm:px-0 sm:w-11/12 ${classes.Section}`}
      ref={props.containerRef}
      // On touch screens a tap on the terminal opens the keyboard (no-op on desktop).
      onClick={(e) => {
        const target = e.target as HTMLElement;
        if (target.closest("button, a, input, textarea, select")) return;
        props.bridge.current.focus?.();
      }}
    >
      {props.children}
      {renderHistory()}
      {props.notice}
      <div className="h-[50px] table table-fixed border-collapse">
        <div
          className={[
            props.showLeading
              ? "relative table-cell h-full align-bottom pr-1 whitespace-nowrap"
              : "hidden",
            usernameWidth,
          ].join(" ")}
        >
          @{user.username}
          {""}
        </div>
        <div
          className={
            props.showLeading
              ? "table-cell h-full align-bottom w-[2ch]"
              : "hidden"
          }
        >
          &gt;&nbsp;
        </div>
        <div className={classes.Wrapper}>
          <div className={classes.CurrentLine} ref={props.terminal} />
          <div
            className={[
              appendConditionalClass(!props.cursorStatus, classes.StopAnimation, classes.Cursor),
              props.mode === TerminalModes.INSERT ? classes.CursorBar : "",
            ].join(" ")}
            ref={props.cursor}
          />
          <MobileInput
            bridge={props.bridge}
            secretRef={props.secretRef}
            getFocus={props.getFocus}
            onFocusChange={setTyping}
          />
        </div>
      </div>
      {props.mode && props.showMode && !touch && <ModeLine mode={props.mode} />}
      {typing && <ArrowBar bridge={props.bridge} />}
    </section>
  );
};

export default Terminal;
