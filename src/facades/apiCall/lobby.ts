import Lobby, { LobbyMember, LobbyMessage, MessageSlice, UnreadSummary } from "@/models/lobby";
import Page from "@/models/page";
import pageDTO from "@/models/dtos/pageDTO";
import lobbyDTO, {
  lobbyMemberDTO,
  lobbyMessageDTO,
  messageSliceDTO,
  unreadSummaryDTO,
} from "@/models/dtos/lobbyDTO";
import BaseAPI from "./base";
import { openEventStream, StreamOptions } from "./eventStream";

const lobbyPath = (name: string) => `/lobbies/${encodeURIComponent(name)}`;

type StreamHandlers = Omit<StreamOptions, "headers">;

export class LobbyAPI extends BaseAPI {
  /** Open public lobbies plus the viewer's own (mine: only those), most recently active first. */
  static async list(page = 1, pageSize = 20, mine = false): Promise<Page<Lobby>> {
    const data = await this.get("/lobbies", { page, page_size: pageSize, mine: mine || undefined });
    return pageDTO(data, lobbyDTO);
  }

  static async create(name: string, isPrivate: boolean): Promise<Lobby> {
    return lobbyDTO(await this.post("/lobbies", { name, is_private: isPrivate }));
  }

  static async getLobby(name: string): Promise<Lobby> {
    return lobbyDTO(await this.get(lobbyPath(name)));
  }

  static async join(name: string): Promise<Lobby> {
    return lobbyDTO(await this.post(`${lobbyPath(name)}/join`));
  }

  static async leave(name: string): Promise<void> {
    await this.post(`${lobbyPath(name)}/leave`);
  }

  static async invite(name: string, username: string): Promise<void> {
    await this.post(`${lobbyPath(name)}/invites`, { username });
  }

  /** Permanent: a closed lobby can't be reopened. */
  static async close(name: string): Promise<Lobby> {
    return lobbyDTO(await this.post(`${lobbyPath(name)}/close`));
  }

  static async members(name: string, page = 1, pageSize = 100): Promise<Page<LobbyMember>> {
    const data = await this.get(`${lobbyPath(name)}/members`, { page, page_size: pageSize });
    return pageDTO(data, lobbyMemberDTO);
  }

  /** The newest messages, those before a message id, or those after one; oldest first. */
  static async messages(
    name: string,
    { before, after, limit }: { before?: string; after?: string; limit?: number } = {},
  ): Promise<MessageSlice> {
    return messageSliceDTO(await this.get(`${lobbyPath(name)}/messages`, { before, after, limit }));
  }

  static async send(name: string, content: string): Promise<LobbyMessage> {
    return lobbyMessageDTO(await this.post(`${lobbyPath(name)}/messages`, { content }));
  }

  /** Marks messages read up to messageId, or all of them. */
  static async markRead(name: string, messageId?: string): Promise<void> {
    await this.post(`${lobbyPath(name)}/read`, messageId ? { message_id: messageId } : undefined);
  }

  static async unread(): Promise<UnreadSummary> {
    return unreadSummaryDTO(await this.get("/lobbies/unread"));
  }

  /** Live events of one lobby: "message" and "closed". */
  static streamLobby(name: string, handlers: StreamHandlers): () => void {
    return openEventStream(this.makeURL(`${lobbyPath(name)}/events`), {
      ...handlers,
      headers: () => this.makeHeaders(true),
    });
  }

  /** The logged-in user's notifications: "message", "invited" and "closed". */
  static streamNotifications(handlers: StreamHandlers): () => void {
    return openEventStream(this.makeURL("/lobbies/events"), {
      ...handlers,
      headers: () => this.makeHeaders(true),
    });
  }
}
