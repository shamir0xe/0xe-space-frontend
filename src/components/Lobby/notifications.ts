import { createContext, useContext } from "react";

export type LobbyNotifications = {
  /** Unread messages per lobby name (lobbies without unread are left out). */
  unread: Record<string, number>;
  total: number;
  /** Lobbies the user was invited to during this visit and hasn't opened yet. */
  invites: string[];
  /** Fetches the counts again. */
  refresh: () => void;
  /** The lobby being viewed: its messages are read as they arrive. */
  setActive: (name: string | null) => void;
};

const empty: LobbyNotifications = {
  unread: {},
  total: 0,
  invites: [],
  refresh: () => {},
  setActive: () => {},
};

export const LobbyNotificationsContext = createContext<LobbyNotifications>(empty);

export const useLobbyNotifications = (): LobbyNotifications =>
  useContext(LobbyNotificationsContext);

/** Unread counts without the lobby being viewed, and their total. */
export const visibleUnread = (
  counts: Record<string, number>,
  active: string | null,
): { unread: Record<string, number>; total: number } => {
  const unread: Record<string, number> = {};
  let total = 0;
  for (const [name, n] of Object.entries(counts)) {
    if (name === active || n <= 0) continue;
    unread[name] = n;
    total += n;
  }
  return { unread, total };
};
