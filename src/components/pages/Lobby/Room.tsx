import { ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import Terminal from "@/components/pages/Terminal";
import useTerminalEngine from "@/components/pages/Terminal/useTerminalEngine";
import Button from "@/components/Button";
import { useAuth } from "@/components/AuthContext";
import { useCursor } from "@/components/CursorContext";
import LobbyNotice from "@/components/Lobby/LobbyNotice";
import { useLobbyNotifications } from "@/components/Lobby/notifications";
import isLoggedIn from "@/actions/user/isLoggedIn";
import { LobbyAPI } from "@/facades/apiCall";
import { ApiError, errorMessage } from "@/facades/apiCall/base";
import Lobby, { LobbyMessage } from "@/models/lobby";
import { lobbyMessageDTO } from "@/models/dtos/lobbyDTO";
import LobbyHeader from "./LobbyHeader";
import { addMessages, Entry, messageBounds, parseRoomLine, ROOM_COMMANDS, timeAgo } from "./roomState";

const PAGE_SIZE = 50;
// Read markers are sent at most this often while messages stream in.
const MARK_READ_DELAY_MS = 500;

const MessageLine = ({ message, own }: { message: LobbyMessage; own: boolean }) => (
  <div className="text-left whitespace-pre-wrap break-words">
    <span
      className={own ? "text-pink-400" : "text-emerald-300"}
      title={message.created_at.toLocaleString()}
    >
      @{message.author.username}
    </span>
    &gt; {message.content}
  </div>
);

const LobbyInfo = ({ lobby }: { lobby: Lobby }) => (
  <div className="text-left text-gray-400 pb-3">
    <p className="indent-0">
      <span className="text-white font-bold"># {lobby.name}</span>
      {" · "}
      {lobby.is_private ? "private" : "public"} · {lobby.member_count}{" "}
      {lobby.member_count === 1 ? "member" : "members"} · owner @{lobby.owner.username}
      {lobby.role && ` · you: ${lobby.role}`}
    </p>
    {lobby.closed && (
      <p className="indent-0 text-red-400">This lobby was closed; it is read-only now.</p>
    )}
  </div>
);

let noteSeq = 0;

/**
 * A lobby's chat room, in the terminal's look: messages as "@user> text" and
 * the vi prompt underneath. Enter sends the line; lines starting with "/" are
 * room commands. New messages stream in; older ones load on demand.
 */
const Room = () => {
  const { name = "" } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { focus } = useCursor();
  const { refresh, setActive } = useLobbyNotifications();
  const loggedIn = isLoggedIn(user);

  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [hasOlder, setHasOlder] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const lobbyRef = useRef<Lobby | null>(null);
  lobbyRef.current = lobby;
  const entriesRef = useRef<Entry[]>([]);
  entriesRef.current = entries;
  const closeArmed = useRef(false);
  const containerRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLDivElement>(null);
  // Set before older messages are prepended, to keep the view where it was.
  const keepScroll = useRef<number | null>(null);
  const stickToBottom = useRef(true);

  const note = useCallback((node: ReactNode) => {
    noteSeq += 1;
    setEntries((list) => [...list, { kind: "note", key: `note#${noteSeq}`, node }]);
  }, []);

  const { terminalRef, cursorRef, positionRef, secretRef, bridge, animation, mode, showLine, getFocus } =
    useTerminalEngine({
      onLineEnd: (line) => handleLine(line),
      onInterrupt: (line) => {
        closeArmed.current = false;
        if (line) note(<div className="text-left text-gray-400">{line}^C</div>);
      },
    });

  // --- read markers ---
  const markTimer = useRef<ReturnType<typeof setTimeout>>();
  const markRead = useCallback(() => {
    clearTimeout(markTimer.current);
    markTimer.current = setTimeout(() => {
      const l = lobbyRef.current;
      if (!l || !l.role || document.hidden) return;
      const { newest } = messageBounds(entriesRef.current);
      if (!newest) return;
      LobbyAPI.markRead(l.name, newest)
        .then(() => refresh())
        .catch(() => {});
    }, MARK_READ_DELAY_MS);
  }, [refresh]);

  useEffect(() => {
    setActive(name);
    const onVisible = () => {
      if (!document.hidden) markRead();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearTimeout(markTimer.current);
      setActive(null);
      refresh();
    };
  }, [name, markRead, refresh, setActive]);

  const isAtBottom = () => {
    const line = terminalRef.current;
    if (!line) return true;
    return line.getBoundingClientRect().bottom <= window.innerHeight + 80;
  };

  const appendMessages = useCallback(
    (messages: LobbyMessage[]) => {
      if (messages.length === 0) return;
      stickToBottom.current = isAtBottom();
      setEntries((list) => addMessages(list, messages, "end"));
      markRead();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [markRead],
  );

  // Fetches what was posted after the newest message shown (after a reconnect).
  const catchUp = useCallback(async () => {
    const l = lobbyRef.current;
    if (!l) return;
    let after = messageBounds(entriesRef.current).newest;
    for (let i = 0; i < 20; i++) {
      const slice = after
        ? await LobbyAPI.messages(l.name, { after, limit: 100 })
        : await LobbyAPI.messages(l.name, { limit: PAGE_SIZE });
      appendMessages(slice.items);
      if (!after || !slice.has_more || slice.items.length === 0) return;
      after = slice.items[slice.items.length - 1].id;
    }
  }, [appendMessages]);

  // --- load the lobby and stream it ---
  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | null = null;
    setLobby(null);
    setEntries([]);
    setError(null);
    setHasOlder(false);
    closeArmed.current = false;
    stickToBottom.current = true;
    (async () => {
      try {
        const [l, slice] = await Promise.all([
          LobbyAPI.getLobby(name),
          LobbyAPI.messages(name, { limit: PAGE_SIZE }),
        ]);
        if (cancelled) return;
        lobbyRef.current = l;
        setLobby(l);
        setEntries((list) => addMessages(list, slice.items, "start"));
        setHasOlder(slice.has_more);
        markRead();
        if (l.closed) return;
        stop = LobbyAPI.streamLobby(name, {
          onOpen: () => {
            catchUp().catch(() => {});
          },
          onEvent: ({ event, data }) => {
            if (event === "message") {
              appendMessages([lobbyMessageDTO(data)]);
            } else if (event === "closed") {
              setLobby((cur) => (cur ? { ...cur, closed: true } : cur));
              note(<div className="text-left text-red-400">The lobby was just closed.</div>);
              stop?.();
            }
          },
        });
        if (cancelled) stop();
      } catch (e) {
        if (cancelled) return;
        setError(
          e instanceof ApiError && e.status === 404
            ? `No lobby named "${name}", or it's private.`
            : `Could not open the lobby: ${errorMessage(e)}`,
        );
      }
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
    // The session decides what can be read: reload when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [name, user.token]);

  // --- scrolling ---
  useLayoutEffect(() => {
    if (keepScroll.current !== null) {
      window.scrollBy(0, document.documentElement.scrollHeight - keepScroll.current);
      keepScroll.current = null;
    } else if (stickToBottom.current) {
      showLine();
    }
  }, [entries, showLine]);

  const loadOlder = useCallback(async () => {
    const l = lobbyRef.current;
    if (!l || loadingOlder) return;
    const { oldest } = messageBounds(entriesRef.current);
    if (!oldest) return;
    setLoadingOlder(true);
    try {
      const slice = await LobbyAPI.messages(l.name, { before: oldest, limit: PAGE_SIZE });
      keepScroll.current = document.documentElement.scrollHeight;
      stickToBottom.current = false;
      setEntries((list) => addMessages(list, slice.items, "start"));
      setHasOlder(slice.has_more);
    } catch (e) {
      note(<div className="text-left text-red-400">Could not load older messages: {errorMessage(e)}</div>);
    } finally {
      setLoadingOlder(false);
    }
  }, [loadingOlder, note]);

  // Scrolling to the top loads the previous page.
  useEffect(() => {
    const top = topRef.current;
    if (!top || !hasOlder || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((seen) => {
      if (seen.some((s) => s.isIntersecting)) loadOlder();
    });
    observer.observe(top);
    return () => observer.disconnect();
  }, [hasOlder, loadOlder]);

  // --- input ---
  const fail = (e: unknown) =>
    note(<div className="text-left text-red-400">{errorMessage(e)}</div>);
  const info = (text: ReactNode) => note(<div className="text-left text-gray-300">{text}</div>);

  const runCommand = async (command: string, args: string[]) => {
    const l = lobbyRef.current;
    if (!l) return;
    if (command !== "close") closeArmed.current = false;
    switch (command) {
      case "help":
        note(
          <ul className="text-left text-gray-300">
            {ROOM_COMMANDS.map((c) => (
              <li key={c.usage}>
                <strong>{c.usage}</strong>: {c.description}
              </li>
            ))}
          </ul>,
        );
        return;
      case "exit":
        navigate("/lobby");
        return;
      case "members": {
        const page = await LobbyAPI.members(l.name);
        info(
          <>
            Members ({page.total}):{" "}
            {page.items.map((m) => `@${m.username}${m.role === "owner" ? " (owner)" : ""}`).join(", ")}
          </>,
        );
        return;
      }
    }
    if (!loggedIn) {
      info("Log in from the terminal first.");
      return;
    }
    switch (command) {
      case "join": {
        const joined = await LobbyAPI.join(l.name);
        setLobby(joined);
        info(`You joined ${l.name}. Say hi!`);
        return;
      }
      case "leave":
        await LobbyAPI.leave(l.name);
        setLobby(await LobbyAPI.getLobby(l.name).catch(() => ({ ...l, role: "" as const })));
        info(`You left ${l.name}.`);
        return;
      case "invite": {
        const handle = args[0]?.replace(/^@/, "");
        if (!handle) {
          info("Usage: /invite <handle>");
          return;
        }
        await LobbyAPI.invite(l.name, handle);
        info(`@${handle} is now a member of ${l.name}.`);
        return;
      }
      case "close":
        if (!closeArmed.current) {
          closeArmed.current = true;
          info("Closing is permanent: nobody can write here anymore. Type /close again to confirm.");
          return;
        }
        closeArmed.current = false;
        setLobby(await LobbyAPI.close(l.name));
        info(`${l.name} is closed.`);
        return;
      default:
        info(`Unknown command /${command}. Type /help for the list.`);
    }
  };

  const send = async (text: string) => {
    const l = lobbyRef.current;
    if (!l) return;
    closeArmed.current = false;
    if (!loggedIn) return info("Log in from the terminal to chat.");
    if (l.closed) return info("This lobby is closed.");
    if (!l.role) {
      return info(l.is_private ? "You aren't a member of this lobby." : "Type /join to join this lobby and chat.");
    }
    stickToBottom.current = true;
    appendMessages([await LobbyAPI.send(l.name, text)]);
  };

  function handleLine(line: string) {
    if (!line.trim()) return;
    const parsed = parseRoomLine(line);
    const run = "command" in parsed
      ? runCommand(parsed.command.name, parsed.command.args)
      : send(parsed.message);
    run.catch(fail);
  }

  const me = user.username;
  return (
    <div className="relative bg-[--background-color] min-h-dvh mx-auto max-w-4xl">
      <LobbyHeader />
      <Terminal
        showLeading={!error && lobby !== null}
        containerRef={containerRef}
        terminal={terminalRef}
        cursor={cursorRef}
        cursorStatus={animation && focus}
        commands={[]}
        responses={[]}
        bridge={bridge}
        secretRef={secretRef}
        getFocus={getFocus}
        notice={<LobbyNotice />}
        mode={mode}
        showMode={focus}
        statusLabel={`lobby/${name}`}
        positionRef={positionRef}
      >
        <div ref={topRef} />
        {error && (
          <div className="text-left">
            <p className="indent-0 text-red-400">{error}</p>
            <Button className="mt-3" onMouseDown={() => navigate("/lobby")}>
              Back to the lobbies
            </Button>
          </div>
        )}
        {!error && lobby === null && <p className="indent-0 text-left text-gray-400">loading...</p>}
        {lobby && (
          <>
            <LobbyInfo lobby={lobby} />
            {hasOlder && (
              <div className="text-left pb-2">
                <Button onMouseDown={() => loadOlder()} className="text-sm text-gray-300">
                  {loadingOlder ? "loading..." : "Load older messages"}
                </Button>
              </div>
            )}
            {!hasOlder && entries.some((e) => e.kind === "message") && (
              <p className="indent-0 text-left text-gray-500 text-sm pb-2">
                — the beginning, {timeAgo(lobby.created_at)} —
              </p>
            )}
            {!entries.some((e) => e.kind === "message") && (
              <p className="indent-0 text-left text-gray-500 pb-2">No messages yet.</p>
            )}
            {entries.map((e) =>
              e.kind === "message" ? (
                <MessageLine key={e.key} message={e.message} own={e.message.author.username === me} />
              ) : (
                <div key={e.key}>{e.node}</div>
              ),
            )}
            {!loggedIn && (
              <p className="indent-0 text-left text-gray-500 text-sm pt-3">Log in from the terminal to chat.</p>
            )}
            {loggedIn && !lobby.role && !lobby.closed && !lobby.is_private && (
              <p className="indent-0 text-left text-gray-500 text-sm pt-3">Type /join to join and chat.</p>
            )}
            {lobby.role && !lobby.closed && (
              <p className="indent-0 text-left text-gray-500 text-sm pt-3">Type to chat; /help for commands.</p>
            )}
          </>
        )}
      </Terminal>
    </div>
  );
};

export default Room;
