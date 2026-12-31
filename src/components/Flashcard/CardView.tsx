import { ReactNode } from "react";
import { Flashcard, Gloss } from "@/models/flashcard";

/** Persian text: right to left, in its own line. */
const Fa = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <p dir="rtl" className={`indent-0 text-right ${className}`}>
    {children}
  </p>
);

const Row = ({ children, className = "" }: { children: ReactNode; className?: string }) => (
  <p className={`indent-0 ${className}`}>{children}</p>
);

const GlossList = ({ label, items }: { label: string; items: Gloss[] }) =>
  items.length === 0 ? null : (
    <Row>
      {label}{" "}
      {items.map((g, i) => (
        <span key={i}>
          {i > 0 && " · "}
          <strong>{g.text}</strong>
          {g.meaning && (
            <span className="text-gray-400">
              {" ("}
              <bdi>{g.meaning}</bdi>)
            </span>
          )}
        </span>
      ))}
    </Row>
  );

/** The front: what you have to remember the meaning of. */
export const CardFront = ({ card }: { card: Flashcard }) => {
  const c = card.content;
  return (
    <div className="space-y-1">
      <Row className="text-lg">
        <strong>{card.term}</strong> <span className="text-xs text-gray-500">{card.langName}</span>
      </Row>
      {c.ipa && <Row>🔊 IPA: {c.ipa}</Row>}
      {c.soundsLike && <Row>🗣️ Sounds like: {c.soundsLike}</Row>}
    </div>
  );
};

/** The back: grammar, the Persian meaning, phrases, similar and opposite words, examples. */
export const CardBack = ({ card }: { card: Flashcard }) => {
  const c = card.content;
  return (
    <div className="space-y-2">
      {c.grammar && <Row className="text-gray-400">{c.grammar}</Row>}
      <div>
        <Row className="text-gray-400">Meaning in Persian:</Row>
        <Fa>{c.meaning}</Fa>
      </div>
      {c.usage.length > 0 && (
        <div>
          {c.usage.map((u, i) => (
            <Row key={i}>
              <strong>{u.text}</strong>{" "}
              <bdi className="text-gray-300">{u.meaning}</bdi>
            </Row>
          ))}
        </div>
      )}
      <GlossList label="📝 Similar:" items={c.synonyms} />
      <GlossList label="↔️ Opposite:" items={c.antonyms} />
      {c.note && (
        <p dir="auto" className="indent-0 text-gray-300">
          💡 {c.note}
        </p>
      )}
      {c.examples.length > 0 && (
        <div className="space-y-1">
          <Row className="text-gray-400">Examples:</Row>
          {c.examples.map((e, i) => (
            <div key={i}>
              <Row>{e.text}</Row>
              {e.translation && <Fa className="text-gray-400">{e.translation}</Fa>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

/** Both sides, as `translate` prints a card. */
const CardView = ({ card }: { card: Flashcard }) => (
  <div className="space-y-2 border-l-2 border-gray-600 pl-3 max-w-2xl">
    <CardFront card={card} />
    <CardBack card={card} />
  </div>
);

export default CardView;
