import Author from "./author";

export type LobbyRole = "owner" | "member" | "";

type Lobby = {
  id: string;
  name: string;
  is_private: boolean;
  closed: boolean;
  closed_at: Date | null;
  owner: Author;
  member_count: number;
  /** The viewer's role: "" when they aren't a member. */
  role: LobbyRole;
  /** Messages from others the viewer hasn't read (0 for non-members). */
  unread: number;
  last_activity_at: Date;
  created_at: Date;
};

export type LobbyMessage = {
  /** A ULID: ids sort by time and work as pagination cursors. */
  id: string;
  lobby: string;
  content: string;
  author: Author;
  created_at: Date;
};

export type LobbyMember = Author & {
  role: Exclude<LobbyRole, "">;
  joined_at: Date;
};

/** A slice of a lobby's messages, oldest first. */
export type MessageSlice = {
  items: LobbyMessage[];
  /** Older messages exist (or newer ones, for an `after` query). */
  has_more: boolean;
};

export type UnreadSummary = {
  items: Array<{ name: string; unread: number }>;
  total: number;
};

export default Lobby;
