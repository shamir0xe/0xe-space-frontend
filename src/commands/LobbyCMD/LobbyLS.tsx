import Button from "@/components/Button";
import Lobby from "@/models/lobby";
import Page, { hasNextPage } from "@/models/page";
import TypeSetterMediator from "@/mediators/TypeSetterMediator";
import { lobbyMeta } from "@/components/pages/Lobby/roomState";

/** The terminal's lobby list: "*" before the lobbies with unread messages. */
const LobbyLS = ({ page }: { page: Page<Lobby> }) => {
  if (page.items.length === 0) {
    return <p>No lobbies yet. Create one with: lobby new &lt;name&gt; [--private]</p>;
  }
  return (
    <div>
      <ul>
        {page.items.map((l) => (
          <li key={l.id}>
            <span className="inline-block w-[2ch] text-pink-400">{l.unread > 0 ? "*" : ""}</span>
            <Button onMouseDown={() => TypeSetterMediator.enter(`lobby open ${l.name}`)} className="px-2">
              {l.name}
            </Button>{" "}
            {l.unread > 0 && <span className="text-pink-400">{l.unread} new · </span>}
            <span className="text-gray-400">{lobbyMeta(l)}</span>
          </li>
        ))}
      </ul>
      {hasNextPage(page) && <p className="text-gray-400 pt-1">More: lobby ls {page.page + 1}</p>}
    </div>
  );
};

export default LobbyLS;
