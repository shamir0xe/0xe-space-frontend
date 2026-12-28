export const LOBBY_USAGE =
  "Usage: lobby [ls [page]] | help | new <name> [--private] | open <name> | join <name> | leave <name> | invite <name> <handle> | members <name> | close <name>";

export const LOBBY_SUBCOMMANDS: Record<string, string> = {
  "ls [page]": "Lists your lobbies and the public ones; * marks unread messages",
  "new <name> [--private]": "Creates a lobby (up to 5 open ones); private ones are invite-only",
  "open <name>": "Opens a lobby's chat room",
  "join <name>": "Joins a public lobby",
  "leave <name>": "Leaves a lobby",
  "invite <name> <handle>": "Adds a user to your private lobby",
  "members <name>": "Lists a lobby's members",
  "close <name>": "Closes your lobby for good",
};

const isPage = (s: string | undefined) => s === undefined || (/^\d+$/.test(s) && Number(s) >= 1);

/** Returns a usage message when the arguments are invalid, otherwise null. */
export const validateLobbyArgs = (sub: string | undefined, args: string[]): string | null => {
  const [first, second] = args;
  switch (sub) {
    case undefined:
    case "ls":
      return isPage(first) && args.length <= 1 ? null : "Usage: lobby ls [page]";
    case "new": {
      const rest = args.filter((a) => a !== "--private");
      return rest.length === 1 && args.length <= 2 ? null : "Usage: lobby new <name> [--private]";
    }
    case "help":
      return null;
    case "open":
    case "join":
    case "leave":
    case "members":
    case "close":
      return first && args.length === 1 ? null : `Usage: lobby ${sub} <name>`;
    case "invite":
      return first && second && args.length === 2 ? null : "Usage: lobby invite <name> <handle>";
    default:
      return LOBBY_USAGE;
  }
};
