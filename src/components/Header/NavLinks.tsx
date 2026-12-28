import { useNavigate } from "react-router-dom";
import Button from "@/components/Button";
import { useLobbyNotifications } from "@/components/Lobby/notifications";

export type Tab = "terminal" | "blog" | "lobby";

// "!" makes each colour win over Button's default gray.
const TABS: Array<{ tab: Tab; label: string; path: string; color: string }> = [
  { tab: "terminal", label: "Terminal", path: "/", color: "!bg-teal-800" },
  { tab: "blog", label: "Blog", path: "/blog", color: "!bg-cyan-900" },
  { tab: "lobby", label: "Lobby", path: "/lobby", color: "!bg-pink-600" },
];

/** The header's "Go to" buttons for the other pages (all of them without current); Lobby shows the unread count. */
const NavLinks = ({ current }: { current?: Tab }) => {
  const navigate = useNavigate();
  const { total } = useLobbyNotifications();
  return (
    <div className="z-20 text-sm whitespace-nowrap">
      Go to &nbsp;
      {TABS.filter((t) => t.tab !== current).map((t) => (
        <Button
          key={t.tab}
          onMouseDown={() => navigate(t.path)}
          className={`relative px-1 py-1.5 mr-1 ${t.color}`}
        >
          {t.label}
          {t.tab === "lobby" && total > 0 && (
            <span
              aria-label={`${total} unread`}
              className="ml-1 px-1.5 rounded-full bg-white text-pink-700 text-xs font-bold"
            >
              {total > 99 ? "99+" : total}
            </span>
          )}
        </Button>
      ))}
    </div>
  );
};

export default NavLinks;
