import { FlashcardAPI } from "@/facades/apiCall";
import CookiesFacade from "@/facades/cookiesFacade";
import { Chat } from "@/helpers/chat/Chat";
import { Flashcard } from "@/models/flashcard";
import { hasNextPage } from "@/models/page";
import Await from "@/commands/LobbyCMD/Await";
import { interval } from "@/components/Flashcard/format";
import { StudySession } from "./session";
import { StudyChat } from "./StudyChat";

const USAGE = (
  <div className="text-left">
    <p className="indent-0">usage: flash-card | flash-card ls [page] | flash-card rm &lt;word&gt;</p>
  </div>
);

const due = (c: Flashcard) => {
  if (c.state === "new") return "new";
  if (!c.dueAt) return "";
  const seconds = (c.dueAt.getTime() - Date.now()) / 1000;
  return seconds <= 0 ? "due" : `in ${interval(seconds)}`;
};

const CardList = ({ page }: { page: number }) => (
  <Await
    promise={FlashcardAPI.list(page)}
    render={(p) =>
      p.total === 0 ? (
        <span>You have no cards yet: translate a word to make one.</span>
      ) : (
        <div>
          {p.items.map((c) => (
            <p key={c.id} className="indent-0">
              <strong>{c.term}</strong> <span className="text-gray-500">{c.lang}</span>{" "}
              <span dir="rtl" className="text-gray-300">
                {c.content.translation}
              </span>{" "}
              <span className="text-xs text-gray-500">· {due(c)}</span>
            </p>
          ))}
          <p className="indent-0 text-xs text-gray-500">
            {p.total} card{p.total === 1 ? "" : "s"}
            {hasNextPage(p) ? ` · more: flash-card ls ${page + 1}` : ""}
          </p>
        </div>
      )
    }
  />
);

const fail = (msg: string): [JSX.Element, null] => [<div className="text-left text-red-400">flash-card: {msg}</div>, null];

/** flash-card: study the due cards; ls lists them, rm deletes one. */
const FlashCardCMD = (...args: string[]): [JSX.Element, Chat | null] => {
  if (!CookiesFacade.readToken()) return fail("log in first (login or register)");
  const [sub, ...rest] = args;
  if (sub === undefined) {
    const session = new StudySession();
    void session.start();
    const chat = new StudyChat(session);
    return [chat.renderHistory(), chat];
  }
  if (sub === "ls") {
    const page = rest[0] === undefined ? 1 : Number(rest[0]);
    if (!Number.isInteger(page) || page < 1) return fail("the page must be a positive number");
    return [<CardList page={page} />, null];
  }
  if (sub === "rm") {
    const term = rest.join(" ");
    if (!term) return fail("which word? flash-card rm <word>");
    return [
      <Await
        promise={FlashcardAPI.remove(term)}
        render={(n) => <span>Deleted {n} card{n === 1 ? "" : "s"}.</span>}
      />,
      null,
    ];
  }
  return [USAGE, null];
};

export default FlashCardCMD;
