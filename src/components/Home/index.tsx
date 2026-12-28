import CommandTypes from "@/commands/types";
import Terminal from "@/components/pages/Terminal";
import Console, { TERMINAL_INPUT_ATTR } from "@/helpers/terminals/viTerminal";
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
import Button from "../Button";
import {
  createBridge,
  keepLineVisible,
  TerminalBridge,
} from "@/components/pages/Terminal/terminalBridge";

const Home = () => {
  const terminalRef = useRef(null);
  const cursorRef = useRef(null);
  const containerRef = useRef<HTMLElement>(null);
  const secretRef = useRef<boolean>(false);
  const [animation, setAnimation] = useState<boolean>(true);
  const [commands, setCommands] = useState<string[]>([]);
  const [responses, setResponses] = useState<JSX.Element[]>([]);
  const [showLeading, setShowLeading] = useState<boolean>(true);
  const chat = useRef<Chat | null>(null);
  const bridge = useRef<TerminalBridge>(createBridge());
  const { user, setUser, getUser } = useAuth();
  const { focus, getFocus, setFocus } = useCursor();
  const navigate = useNavigate();
  const showLine = () => {
    // With the on-screen keyboard open, keep the line above it instead.
    if (bridge.current.reveal?.()) return;
    keepLineVisible(terminalRef.current);
  };

  useEffect(() => {
    let animationTimeout: ReturnType<typeof setTimeout> | null = null;
    const delayAnimation = () => {
      setAnimation(false);
      if (animationTimeout) clearTimeout(animationTimeout);
      animationTimeout = setTimeout(() => setAnimation(true), 200);
    };
    const [closure, virtualKeyPress, chatHistoryPush, chatHistoryPop, setLine, interrupt] = Console(
      {
        secretRef: secretRef,
        ref: terminalRef,
        cursorRef: cursorRef,
        onClick: () => {
          showLine();

          delayAnimation();
        },
        getFocus: getFocus,
        onLineChange: (line, cursor) => bridge.current.onLineChange?.(line, cursor),
        onInterrupt: (line: string) => {
          // Ctrl+C, like in a shell: stop the auto-typing and the running chat,
          // leave the abandoned line in the output and give a fresh prompt.
          TypeSetterMediator.cancel();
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
          chatHistoryPop();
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
              chatHistoryPush();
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
                  chatHistoryPop();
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
                chatHistoryPop();
                // TODO: Add some states to show/hide the terminal
                // line, more specific for passwords or other inputs
              });
          }
        },
      },
    );

    bridge.current.setLine = setLine;
    bridge.current.press = (key) => virtualKeyPress({ key } as KeyboardEvent);
    bridge.current.interrupt = interrupt;
    TypeSetterMediator.initialize(virtualKeyPress);
    // TODO:, remove this
    setTimeout(() => TypeSetterMediator.enter("about_me"), 500);
    return () => {
      return closure();
    };
  }, []);

  useEffect(() => {
    showLine();
  }, [responses]);

  useEffect(() => {
    console.log(`Updated User: ${user.name}`);
  }, [user]);

  const TerminalHeader = ({ navigate }: { navigate: (path: string) => void }): JSX.Element => {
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
        <div className="z-20 text-sm">
          Go to &nbsp;
          <Button
            onMouseDown={() => {
              navigate("/blog");
            }}
            className="px-1 py-1.5 mr-1 bg-teal-800"
          >
            Blog
          </Button>
        </div>
      </Header>
    );
  };

  return (
    <div className="relative bg-[--background-color] min-h-dvh mx-auto max-w-4xl">
      <TerminalHeader navigate={navigate} />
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
      />
    </div>
  );
};

export default Home;
