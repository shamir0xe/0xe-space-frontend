/* eslint-disable @typescript-eslint/no-explicit-any */
import Lobby, { LobbyMember, LobbyMessage, MessageSlice, UnreadSummary } from "../lobby";

const lobbyDTO = (data: any): Lobby => ({
  id: data.id,
  name: data.name,
  is_private: Boolean(data.is_private),
  closed: Boolean(data.closed),
  closed_at: data.closed_at ? new Date(data.closed_at) : null,
  owner: data.owner,
  member_count: data.member_count ?? 0,
  role: data.role ?? "",
  unread: data.unread ?? 0,
  last_activity_at: new Date(data.last_activity_at),
  created_at: new Date(data.created_at),
});

export const lobbyMessageDTO = (data: any): LobbyMessage => ({
  id: data.id,
  lobby: data.lobby,
  content: data.content ?? "",
  author: data.author,
  created_at: new Date(data.created_at),
});

export const lobbyMemberDTO = (data: any): LobbyMember => ({
  id: data.id,
  username: data.username,
  name: data.name ?? null,
  role: data.role,
  joined_at: new Date(data.joined_at),
});

export const messageSliceDTO = (data: any): MessageSlice => ({
  items: Array.isArray(data?.items) ? data.items.map(lobbyMessageDTO) : [],
  has_more: Boolean(data?.has_more),
});

export const unreadSummaryDTO = (data: any): UnreadSummary => ({
  items: Array.isArray(data?.items)
    ? data.items.map((it: any) => ({ name: it.name, unread: it.unread ?? 0 }))
    : [],
  total: data?.total ?? 0,
});

export default lobbyDTO;
