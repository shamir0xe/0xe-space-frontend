import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { LobbyAPI } from "@/facades/apiCall";
import { useAuth } from "@/components/AuthContext";
import isLoggedIn from "@/actions/user/isLoggedIn";
import { LobbyNotificationsContext, visibleUnread } from "./notifications";

// Several events in a row (a burst of messages) cause one fetch.
const REFRESH_DEBOUNCE_MS = 300;

/**
 * Keeps the logged-in user's unread lobby messages up to date: fetched on
 * login and refreshed by the notification stream, for the header badge, the
 * terminal notice and the lobby lists.
 */
const LobbyNotificationsProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth();
  const loggedIn = isLoggedIn(user);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [invites, setInvites] = useState<string[]>([]);
  const [active, setActiveState] = useState<string | null>(null);
  const activeRef = useRef<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const generation = useRef(0);

  const fetchNow = useCallback(() => {
    const gen = generation.current;
    LobbyAPI.unread()
      .then((summary) => {
        if (gen !== generation.current) return; // logged out meanwhile
        setCounts(Object.fromEntries(summary.items.map((it) => [it.name, it.unread])));
      })
      .catch(() => {});
  }, []);

  const refresh = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(fetchNow, REFRESH_DEBOUNCE_MS);
  }, [fetchNow]);

  const setActive = useCallback((name: string | null) => {
    activeRef.current = name;
    setActiveState(name);
    if (name) setInvites((list) => list.filter((n) => n !== name));
  }, []);

  useEffect(() => {
    generation.current += 1;
    setCounts({});
    setInvites([]);
    if (!loggedIn) return;
    fetchNow();
    const stop = LobbyAPI.streamNotifications({
      // Also after reconnecting: events may have been missed meanwhile.
      onOpen: refresh,
      onEvent: ({ event, data }) => {
        const d = data as { lobby?: string; author?: string };
        if (event === "message" && d.author === user.username) return;
        if (event === "invited" && d.lobby && d.lobby !== activeRef.current) {
          const name = d.lobby;
          setInvites((list) => (list.includes(name) ? list : [...list, name]));
        }
        refresh();
      },
    });
    return () => {
      stop();
      clearTimeout(timer.current);
    };
  }, [loggedIn, user.username, fetchNow, refresh]);

  const value = useMemo(() => {
    const { unread, total } = visibleUnread(counts, active);
    return { unread, total, invites, refresh, setActive };
  }, [counts, active, invites, refresh, setActive]);

  return (
    <LobbyNotificationsContext.Provider value={value}>
      {children}
    </LobbyNotificationsContext.Provider>
  );
};

export default LobbyNotificationsProvider;
