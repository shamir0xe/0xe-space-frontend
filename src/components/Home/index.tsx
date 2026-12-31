import CommandTypes from "@/commands/types";
import Terminal from "@/components/pages/Terminal";
import { TERMINAL_INPUT_ATTR } from "@/helpers/terminals/viTerminal";
import ResponseTypes from "@/mediators/CommandMediator/responses";
import CommandMediator from "@/mediators/CommandMediator";
import TypeSetterMediator from "@/mediators/TypeSetterMediator";
import { useEffect, useRef, useState } from "react";
import "./home.css";
import { useAuth } from "@/components/AuthContext";
import { Chat } from "@/helpers/chat/Chat";
import { useCursor } from "@/components/CursorContext";
import { useNavigate } from "react-router-dom";
import Header from "../Header";
import useTerminalEngine from "@/components/pages/Terminal/useTerminalEngine";
import NavLinks from "../Header/NavLinks";
import LobbyNotice from "../Lobby/LobbyNotice";
import { cancelAiRequests } from "@/commands/AiCMD/pending";
import { complete } from "@/helpers/completion";

const COMMAND_NAMES = Object.values(CommandTypes) as string[];

const Home = () => {
  const containerRef = useRef<HTMLElement>(null);
  const [commands, setCommands] = useState<string[]>([]);
  const [responses, setResponses] = useState<JSX.Element[]>([]);
  const [showLeading, setShowLeading] = useState<boolean>(true);
  const chat = useRef<Chat | null>(null);
  const { user, setUser, getUser } = useAuth();
  const { focus, getFocus, setFocus } = useCursor();
  const navigate = useNavigate();
  /** The line of the last Tab that had several matches: a second Tab on it lists them. */
  const ambiguousTab = useRef<string | null>(null);

  const { terminalRef, cursorRef, positionRef, secretRef, bridge, engine, animation, mode, showLine } =
    useTerminalEngine({
      onComplete: (line: string, cursor: number) => {
        // Command names only, at the prompt: not inside an interactive command.
        if (chat.current != null) return null;
        const done = complete(line, cursor, COMMAND_NAMES);
        const listed = done?.candidates;
        if (!listed) {
          ambiguousTab.current = null;
          return done;
        }
        if (ambiguousTab.current !== line) {
          ambiguousTab.current = line;
          return null;
        }
        // Like bash: the second Tab shows the matches, and the line stays as typed.
        ambiguousTab.current = null;
        setCommands((commands) => [...commands, line]);
        setResponses((responses) => [
          ...responses,
          <div className="text-left text-gray-300 break-words">{listed.join("  ")}</div>,
        ]);
        return null;
      },
      onInterrupt: (line: string) => {
        // Ctrl+C, like in a shell: stop the auto-typing and the running chat,
        // leave the abandoned line in the output and give a fresh prompt.
        TypeSetterMediator.cancel();
        cancelAiRequests();
        const curChat = chat.current;
        if (curChat == null) {
          setCommands((commands) => [...commands, `${line}^C`]);
          setResponses((responses) => [...responses, ResponseTypes.BLANK()]);
          return;
        }
        const shown = secretRef.current ? "*".repeat(line.length) : line;
        // Leave an editor first: it hands the keys back to the terminal on blur,
        // which it can't do once it's gone from the output.
        const active = document.activeElement;
        if (
          active instanceof HTMLElement &&
          active !== document.body &&
          !active.hasAttribute(TERMINAL_INPUT_ATTR)
        ) {
          active.blur();
        }
        chat.current = null;
        secretRef.current = false;
        setShowLeading(true);
        engine.current?.chatHistoryPop();
        const cancelled = curChat.cancel(shown);
        setResponses((responses) => [...responses.slice(0, responses.length - 1), cancelled]);
      },
      onLineEnd: (command: string) => {
        if (chat.current == null) {
          console.log(`command: ${command}`);
          const [cmd, response, interactiveChat] = CommandMediator(
            command,
            navigate,
            {
              getUser,
              setUser,
            },
            { getFocus, setFocus },
            secretRef,
          );
          console.log(`cmd: ${cmd}`);
          if (interactiveChat && !interactiveChat.isEnded()) {
            console.log("Enter the chat mode");
            chat.current = interactiveChat;
            setShowLeading(false);
            engine.current?.chatHistoryPush();
          }
          if (cmd === CommandTypes.CLEAR) {
            setCommands(() => []);
            setResponses(() => []);
          } else {
            setCommands((commands) => [...commands, command]);
            setResponses((responses) => [...responses, response]);
          }
        } else {
          // in the interactive chat
          console.log("Chat Mode");
          const curChat = chat.current;
          curChat
            .recieve(command)
            .then((res) => {
              // Cancelled with Ctrl+C meanwhile: the prompt has moved on.
              if (curChat.cancelled) return;
              console.log(res);
              if (curChat.isEnded()) {
                chat.current = null;
                setShowLeading(true);
                engine.current?.chatHistoryPop();
              }
              setResponses((responses) => [
                ...responses.slice(0, responses.length - 1),
                res,
              ]);
            })
            .catch((e) => {
              console.log(`exception: ${e}`);
              if (curChat.cancelled) return;
              chat.current = null;
              setShowLeading(true);
              engine.current?.chatHistoryPop();
              // TODO: Add some states to show/hide the terminal
              // line, more specific for passwords or other inputs
            });
        }
      },
    });

  useEffect(() => {
    if (!engine.current) return;
    TypeSetterMediator.initialize(engine.current.press);
    // TODO:, remove this
    const welcome = setTimeout(() => TypeSetterMediator.enter("about_me"), 500);
    return () => {
      clearTimeout(welcome);
      TypeSetterMediator.cancel();
    };
  }, [engine]);

  useEffect(() => {
    showLine();
  }, [responses, showLine]);

  useEffect(() => {
    console.log(`Updated User: ${user.name}`);
  }, [user]);

  const TerminalHeader = (): JSX.Element => {
    return (
      <Header
        className="flex items-center w-full justify-between text-white"
        bgColor="bg-emerald-400"
      >
        <div className="flex-initial min-h-12 table z-20">
          <p className="table-cell align-middle text-left">
            <strong>&lt;Terminal&gt;</strong>
          </p>
        </div>
        <NavLinks current="terminal" />
      </Header>
    );
  };

  return (
    <div className="relative bg-[--background-color] min-h-dvh mx-auto max-w-4xl">
      <TerminalHeader />
      <Terminal
        showLeading={showLeading}
        containerRef={containerRef}
        terminal={terminalRef}
        cursor={cursorRef}
        cursorStatus={animation && focus}
        commands={commands}
        responses={responses}
        bridge={bridge}
        secretRef={secretRef}
        getFocus={getFocus}
        notice={<LobbyNotice />}
        mode={mode}
        showMode={focus}
        statusLabel="terminal"
        positionRef={positionRef}
      />
    </div>
  );
};

export default Home;
