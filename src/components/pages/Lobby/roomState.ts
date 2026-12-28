import { ReactNode } from "react";
import Lobby, { LobbyMessage } from "@/models/lobby";

/** A line of the room: a message, or local output (command results, errors). */
export type Entry =
  | { kind: "message"; key: string; message: LobbyMessage }
  | { kind: "note"; key: string; node: ReactNode };

/**
 * Adds messages to the room, skipping those already shown (the same message
 * can arrive from the stream and from a fetch). Older pages go to the start;
 * new messages go to the end, after any local output shown meanwhile.
 */
export const addMessages = (
  entries: Entry[],
  messages: LobbyMessage[],
  where: "start" | "end",
): Entry[] => {
  const seen = new Set(entries.flatMap((e) => (e.kind === "message" ? [e.message.id] : [])));
  const fresh: Entry[] = [];
  for (const message of [...messages].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    if (seen.has(message.id)) continue;
    seen.add(message.id);
    fresh.push({ kind: "message", key: message.id, message });
  }
  if (fresh.length === 0) return entries;
  return where === "start" ? [...fresh, ...entries] : [...entries, ...fresh];
};

/** The id of the oldest and newest message shown, for paging and catching up. */
export const messageBounds = (entries: Entry[]): { oldest?: string; newest?: string } => {
  let oldest: string | undefined;
  let newest: string | undefined;
  for (const e of entries) {
    if (e.kind !== "message") continue;
    if (oldest === undefined || e.message.id < oldest) oldest = e.message.id;
    if (newest === undefined || e.message.id > newest) newest = e.message.id;
  }
  return { oldest, newest };
};

export type RoomCommand = { name: string; args: string[] };

/**
 * A line starting with "/" is a room command; "//text" sends "/text".
 * Returns the command, or the message to send.
 */
export const parseRoomLine = (line: string): { command: RoomCommand } | { message: string } => {
  const text = line.trim();
  if (text.startsWith("//")) return { message: text.slice(1) };
  if (!text.startsWith("/")) return { message: text };
  const [name, ...args] = text.slice(1).split(/\s+/);
  return { command: { name: name.toLowerCase(), args } };
};

export const ROOM_COMMANDS: Array<{ usage: string; description: string }> = [
  { usage: "/help", description: "Shows these commands" },
  { usage: "/join", description: "Joins this public lobby, so you can chat" },
  { usage: "/leave", description: "Leaves the lobby" },
  { usage: "/invite <handle>", description: "Adds a user to this private lobby (owner or admin)" },
  { usage: "/members", description: "Lists the members" },
  { usage: "/close", description: "Closes the lobby for good (owner or admin)" },
  { usage: "/exit", description: "Back to the lobby list" },
  { usage: "//text", description: "Sends a message starting with /" },
];

/** "just now", "5m ago", "3h ago", "2d ago", or the date. */
export const timeAgo = (date: Date, now: Date = new Date()): string => {
  const s = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`;
  if (s < 7 * 86400) return `${Math.floor(s / 86400)}d ago`;
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
};

/** "public · 3 members · owner · 5m ago" */
export const lobbyMeta = (l: Lobby, now: Date = new Date()): string =>
  [
    l.is_private ? "private" : "public",
    `${l.member_count} ${l.member_count === 1 ? "member" : "members"}`,
    l.role || null,
    l.closed ? "closed" : null,
    timeAgo(l.last_activity_at, now),
  ]
    .filter(Boolean)
    .join(" · ");
