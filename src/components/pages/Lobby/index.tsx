import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import Button from "@/components/Button";
import { useAuth } from "@/components/AuthContext";
import { useLobbyNotifications } from "@/components/Lobby/notifications";
import isLoggedIn from "@/actions/user/isLoggedIn";
import { LobbyAPI } from "@/facades/apiCall";
import { errorMessage } from "@/facades/apiCall/base";
import Lobby from "@/models/lobby";
import { hasNextPage } from "@/models/page";
import LobbyHeader from "./LobbyHeader";
import { lobbyMeta } from "./roomState";

const PAGE_SIZE = 20;

/** The lobbies you're in and the open public ones, most recently active first. */
const LobbyList = () => {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { unread, total } = useLobbyNotifications();
  const [lobbies, setLobbies] = useState<Lobby[]>([]);
  const [page, setPage] = useState(1);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const loggedIn = isLoggedIn(user);

  const load = useCallback(async (upTo: number) => {
    setLoading(true);
    try {
      // Reloading every page shown keeps the order fresh after new messages.
      const pages = await Promise.all(
        Array.from({ length: upTo }, (_, i) => LobbyAPI.list(i + 1, PAGE_SIZE)),
      );
      const seen = new Set<string>();
      setLobbies(pages.flatMap((p) => p.items).filter((l) => !seen.has(l.id) && seen.add(l.id)));
      setMore(hasNextPage(pages[pages.length - 1]));
      setError(null);
    } catch (e) {
      setError(`Could not load the lobbies: ${errorMessage(e)}`);
    } finally {
      setLoading(false);
    }
  }, []);

  // New messages (total changes) can reorder the list.
  useEffect(() => {
    load(page);
  }, [load, page, user.token, total]);

  const open = (name: string) => navigate(`/lobby/${encodeURIComponent(name)}`);

  return (
    <div className="relative bg-[--background-color] min-h-dvh mx-auto max-w-4xl text-[--code-color]">
      <LobbyHeader />
      <section className="mx-auto w-full px-3 sm:px-0 sm:w-11/12 my-12 font-[family-name:var(--code-font)] text-left">
        <h1 className="font-extrabold pb-2">Lobbies</h1>
        <p className="indent-0 text-gray-400 text-sm pb-5">
          Chat rooms. Open one to read it; join to chat.{" "}
          {loggedIn
            ? "Create and manage them from the terminal: lobby new <name> [--private], lobby help."
            : "Log in from the terminal to create or join one."}
        </p>
        {error && <p className="indent-0 text-red-400 pb-3">{error}</p>}
        {!loading && !error && lobbies.length === 0 && (
          <p className="indent-0 text-gray-400">No lobbies yet.</p>
        )}
        <ul>
          {lobbies.map((l) => {
            const n = unread[l.name] ?? 0;
            return (
              <li key={l.id} className="py-1.5 flex flex-wrap items-baseline gap-x-3">
                <span className="w-[1ch] text-pink-400" aria-label={n > 0 ? "unread" : undefined}>
                  {n > 0 ? "*" : ""}
                </span>
                <Button onMouseDown={() => open(l.name)} className={`px-2 ${l.closed ? "text-gray-500" : ""}`}>
                  {l.name}
                </Button>
                {n > 0 && <span className="text-pink-400 text-sm">{n} new</span>}
                <span className="text-gray-400 text-sm">{lobbyMeta(l)}</span>
              </li>
            );
          })}
        </ul>
        <div className="pt-5">
          {loading ? (
            <span className="text-gray-400">loading...</span>
          ) : (
            more && <Button onMouseDown={() => setPage((p) => p + 1)}>Load more</Button>
          )}
        </div>
      </section>
    </div>
  );
};

export default LobbyList;
