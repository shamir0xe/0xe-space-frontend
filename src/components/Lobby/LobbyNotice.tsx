import { ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useLobbyNotifications } from "./notifications";

/**
 * A "you have new mail" line for the terminal: lobbies with unread messages
 * and new invites, each opening the lobby.
 */
const Link = ({ onOpen, children }: { onOpen: () => void; children: ReactNode }) => (
  <button type="button" onClick={onOpen} className="text-pink-300 hover:underline">
    {children}
  </button>
);

const LobbyNotice = () => {
  const { unread, invites } = useLobbyNotifications();
  const navigate = useNavigate();
  const names = Object.keys(unread);
  const newInvites = invites.filter((n) => !(n in unread));
  if (names.length === 0 && newInvites.length === 0) return null;
  const open = (name: string) => navigate(`/lobby/${encodeURIComponent(name)}`);
  return (
    <div role="status" className="text-left text-pink-400 pt-3 text-sm">
      {names.length > 0 && (
        <p className="indent-0">
          ✉ New messages in{" "}
          {names.map((name, i) => (
            <span key={name}>
              {i > 0 && ", "}
              <Link onOpen={() => open(name)}>*{name}</Link>{" "}
              ({unread[name]})
            </span>
          ))}
        </p>
      )}
      {newInvites.length > 0 && (
        <p className="indent-0">
          ✉ You were invited to{" "}
          {newInvites.map((name, i) => (
            <span key={name}>
              {i > 0 && ", "}
              <Link onOpen={() => open(name)}>{name}</Link>
            </span>
          ))}
        </p>
      )}
    </div>
  );
};

export default LobbyNotice;
