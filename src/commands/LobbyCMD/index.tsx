import { NavigateFunction } from "react-router-dom";
import { LobbyAPI } from "@/facades/apiCall";
import { Chat } from "@/helpers/chat/Chat";
import Await from "./Await";
import LobbyLS from "./LobbyLS";
import { LobbyCloseChat } from "./LobbyCloseChat";
import { LOBBY_SUBCOMMANDS, LOBBY_USAGE, validateLobbyArgs } from "./args";

const text = (s: string) => <div className="text-left">{s}</div>;

/** The `lobby` command: lists and manages lobbies; `open` goes to the chat room. */
const LobbyCMD = (
  navigate: NavigateFunction,
  ...all: string[]
): [JSX.Element, Chat | null] => {
  const [sub, ...args] = all;
  const usage = validateLobbyArgs(sub, args);
  if (usage) return [text(usage), null];
  const name = (args[0] ?? "").toLowerCase();

  switch (sub) {
    case undefined:
    case "ls": {
      const page = LobbyAPI.list(args[0] ? Number(args[0]) : 1);
      return [<Await promise={page} render={(p) => <LobbyLS page={p} />} />, null];
    }
    case "new": {
      const isPrivate = args.includes("--private");
      const lobbyName = args.find((a) => a !== "--private") ?? "";
      const created = LobbyAPI.create(lobbyName, isPrivate);
      return [
        <Await
          promise={created}
          render={(l) => (
            <>
              Created the {l.is_private ? "private" : "public"} lobby <strong>{l.name}</strong>.
              {l.is_private && ` Invite people with: lobby invite ${l.name} <handle>.`} Open it with: lobby
              open {l.name}
            </>
          )}
        />,
        null,
      ];
    }
    case "help":
      return [
        <ul className="text-left">
          {Object.entries(LOBBY_SUBCOMMANDS).map(([usage, description]) => (
            <li key={usage}>
              <strong>lobby {usage}</strong>: {description}
            </li>
          ))}
        </ul>,
        null,
      ];
    case "open":
      navigate(`/lobby/${encodeURIComponent(name)}`);
      return [text(`Opening ${name}...`), null];
    case "join": {
      const joined = LobbyAPI.join(name);
      return [<Await promise={joined} render={(l) => `You joined ${l.name}. Open it with: lobby open ${l.name}`} />, null];
    }
    case "leave": {
      const left = LobbyAPI.leave(name);
      return [<Await promise={left} render={() => `You left ${name}.`} />, null];
    }
    case "invite": {
      const handle = args[1].replace(/^@/, "");
      const invited = LobbyAPI.invite(name, handle);
      return [<Await promise={invited} render={() => `@${handle} is now a member of ${name}.`} />, null];
    }
    case "members": {
      const members = LobbyAPI.members(name);
      return [
        <Await
          promise={members}
          render={(p) =>
            `Members of ${name} (${p.total}): ` +
            p.items.map((m) => `@${m.username}${m.role === "owner" ? " (owner)" : ""}`).join(", ")
          }
        />,
        null,
      ];
    }
    case "close": {
      const chat = new LobbyCloseChat(name);
      return [chat.renderHistory(), chat];
    }
  }
  return [text(LOBBY_USAGE), null];
};

export default LobbyCMD;
