import { useSyncExternalStore } from "react";
import Button from "@/components/Button";
import { CardBack, CardFront } from "@/components/Flashcard/CardView";
import { interval, RATINGS } from "@/components/Flashcard/format";
import { StudySession } from "./session";

const Counts = ({ s }: { s: StudySession["state"] }) => (
  <p className="indent-0 text-xs" aria-label="cards left">
    <span className="text-sky-400">{s.counts.new} new</span> ·{" "}
    <span className="text-red-400">{s.counts.learning} learning</span> ·{" "}
    <span className="text-emerald-400">{s.counts.review} to review</span>
  </p>
);

/** The card being studied: the back blurred until shown, then Anki's four answers. */
const StudyView = ({ session }: { session: StudySession }) => {
  const s = useSyncExternalStore(session.subscribe, session.getState);
  switch (s.status) {
    case "loading":
      return <div className="text-left text-gray-400">...</div>;
    case "error":
      return <div className="text-left text-red-400">flash-card: {s.error}</div>;
    case "done":
      return (
        <div className="text-left">
          {s.reviewed > 0 ? `Done for now: ${s.reviewed} answered. ` : "Nothing to study right now. "}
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
      <div className="border-l-2 border-gray-600 pl-3 space-y-3">
        <CardFront card={card} />
        <div className="relative">
          <div
            aria-hidden={!s.revealed}
            data-revealed={s.revealed}
            className={s.revealed ? "" : "blur-md select-none pointer-events-none"}
          >
            <CardBack card={card} />
          </div>
          {!s.revealed && (
            <div className="absolute inset-0 flex items-center justify-center">
              <Button onMouseDown={() => session.reveal()}>Show answer</Button>
            </div>
          )}
        </div>
      </div>
      {s.revealed ? (
        <div className="flex flex-wrap gap-2" role="group" aria-label="answer">
          {RATINGS.map(({ rating, label, color }) => (
            <Button key={rating} className={`${color} ${s.busy ? "opacity-50" : ""}`} onMouseDown={() => session.rate(rating)}>
              {label} <span className="text-xs text-gray-300">{s.previews ? interval(s.previews[rating]) : ""}</span>
            </Button>
          ))}
        </div>
      ) : null}
      <p className="indent-0 text-xs text-gray-500">
        {s.hint ||
          (s.revealed
            ? "Type 1 again · 2 hard · 3 good · 4 easy and Enter (Enter alone = good), q to quit"
            : "Press Enter (or click) to show the answer, q to quit")}
      </p>
    </div>
  );
};

export default StudyView;
