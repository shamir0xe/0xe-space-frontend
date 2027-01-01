import { useSyncExternalStore } from "react";
import Button from "@/components/Button";
import { CardDetails, StudyAnswer, StudyFront } from "@/components/Flashcard/CardView";
import { hasDetails, interval, RATINGS, reviewDay } from "@/components/Flashcard/format";
import { StudySession } from "./session";

const Counts = ({ s }: { s: StudySession["state"] }) => (
  <p className="indent-0 text-xs" aria-label="cards left">
    <span className="text-sky-400">{s.counts.new} new</span> ·{" "}
    <span className="text-red-400">{s.counts.learning} learning</span> ·{" "}
    <span className="text-emerald-400">{s.counts.review} to review</span>
    {s.upcoming.count > 0 && <span className="text-gray-400"> · {s.upcoming.count} upcoming</span>}
  </p>
);

/** The reviews left for another day, e.g. "2 cards scheduled, next review tomorrow. " */
const scheduled = ({ count, nextAt }: StudySession["state"]["upcoming"]) =>
  count > 0 && nextAt ? `${count} ${count === 1 ? "card" : "cards"} scheduled, next review ${reviewDay(nextAt)}. ` : "";

/** Keeps the focus, and so the phone keyboard, where it is. */
const keepFocus = (e: React.MouseEvent) => e.preventDefault();

const ConnectionProblem = ({ session }: { session: StudySession }) => (
  <div className="flex flex-wrap items-center gap-3 w-full max-w-md" role="alert">
    <span className="text-amber-400">Connection problem</span>
    <button
      type="button"
      className="px-5 py-1 rounded border border-transparent hover:border-white bg-gray-700"
      onMouseDown={keepFocus}
      onClick={() => void session.retry()}
    >
      Try again
    </button>
  </div>
);

/** The card being studied: a card with its answer left out until shown, then Anki's four answers. */
const StudyView = ({ session }: { session: StudySession }) => {
  const s = useSyncExternalStore(session.subscribe, session.getState);
  switch (s.status) {
    case "loading":
      return <div className="text-left text-gray-400">...</div>;
    case "offline":
      return (
        <div className="text-left space-y-2">
          <ConnectionProblem session={session} />
          <p className="indent-0 text-xs text-gray-500">Press Enter (or click) to try again, q to quit</p>
        </div>
      );
    case "error":
      return <div className="text-left text-red-400">flash-card: {s.error}</div>;
    case "done":
      return (
        <div className="text-left">
          {s.reviewed > 0 ? `Done for now: ${s.reviewed} answered. ` : "Nothing to study right now. "}
          {scheduled(s.upcoming)}
          <span className="text-gray-400">
            Add cards with translate. Press Enter to get back to the prompt.
          </span>
        </div>
      );
    case "ended":
      return <div className="text-left text-gray-400">flash-card: stopped after {s.reviewed} answered.</div>;
  }
  const card = s.card!;
  return (
    <div className="text-left space-y-3 max-w-2xl" data-flashcard={card.id}>
      <Counts s={s} />
      {/* min-h keeps the card the same size when the answer appears. */}
      <div
        data-revealed={s.revealed}
        aria-busy={s.busy}
        className={`flex flex-col w-full max-w-md min-h-[22rem] p-4 rounded-xl border border-gray-600 bg-gray-800 shadow-lg ${s.busy ? "flashcard-busy" : ""}`}
      >
        <p className="indent-0 text-xs text-gray-500">{card.langName}</p>
        <div className="flex-1 flex flex-col justify-center gap-3 py-3">
          <StudyFront card={card} />
          {s.revealed && (
            <div className="border-t border-gray-600 pt-3">
              <StudyAnswer card={card} />
            </div>
          )}
          {s.expanded && (
            <div className="border-t border-gray-600 pt-3">
              <CardDetails card={card} />
            </div>
          )}
        </div>
        <div className="flex items-center justify-center min-h-8">
          {!s.revealed ? (
            <Button onMouseDown={() => session.reveal()}>Show answer</Button>
          ) : (
            hasDetails(card) && (
              <button
                type="button"
                aria-expanded={s.expanded}
                className="px-3 py-1 text-sm text-sky-400 hover:underline"
                disabled={s.busy}
                onMouseDown={keepFocus}
                onClick={() => session.toggleDetails()}
              >
                {s.expanded ? "Show less" : "Read more..."}
              </button>
            )
          )}
        </div>
      </div>
      {s.failed && <ConnectionProblem session={session} />}
      {s.revealed && !s.failed && (
        <div
          className={`grid grid-cols-4 gap-2 w-full max-w-md ${s.busy ? "flashcard-busy" : ""}`}
          role="group"
          aria-label="answer"
        >
          {RATINGS.map(({ rating, label, color }) => (
            <button
              key={rating}
              type="button"
              disabled={s.busy}
              className={`px-1 py-1 text-center rounded border border-transparent enabled:hover:border-white ${color}`}
              onMouseDown={keepFocus}
              onClick={() => void session.rate(rating)}
            >
              {label} <span className="block text-xs text-gray-300">{s.previews ? interval(s.previews[rating]) : ""}</span>
            </button>
          ))}
        </div>
      )}
      <p className="indent-0 text-xs text-gray-500">
        {s.hint ||
          (s.failed
            ? "Press Enter (or click) to try again, q to quit"
            : s.revealed
            ? "Type 1 again · 2 hard · 3 good · 4 easy and Enter (Enter alone = good), m for more, q to quit"
            : "Press Enter (or click) to show the answer, q to quit")}
      </p>
    </div>
  );
};

export default StudyView;
