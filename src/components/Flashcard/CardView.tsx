import { ReactNode } from "react";
import { Example, Flashcard, Gloss } from "@/models/flashcard";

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

const ExampleItem = ({ example, className = "", faClassName = "" }: { example: Example; className?: string; faClassName?: string }) => (
  <div>
    <Row className={className}>{example.text}</Row>
    {example.translation && <Fa className={`text-gray-400 ${faClassName}`}>{example.translation}</Fa>}
  </div>
);

const Examples = ({ items }: { items: Example[] }) =>
  items.length === 0 ? null : (
    <div className="space-y-1">
      <Row className="text-gray-400">Examples:</Row>
      {items.map((e, i) => (
        <ExampleItem key={i} example={e} />
      ))}
    </div>
  );

/** Phrases, similar and opposite words, and a tip. */
const Extras = ({ card }: { card: Flashcard }) => {
  const c = card.content;
  return (
    <>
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
    </>
  );
};

/** A study card's front: what you have to remember the meaning of. */
export const StudyFront = ({ card }: { card: Flashcard }) => {
  const c = card.content;
  return (
    <div className="space-y-1 break-words">
      <p dir="auto" className="indent-0 !text-center text-2xl">
        <strong>{card.term}</strong>
      </p>
      {c.ipa && <Row className="!text-center text-gray-300">{c.ipa}</Row>}
      {c.soundsLike && <Row className="!text-center text-sm text-gray-400">{c.soundsLike}</Row>}
    </div>
  );
};

/** A study card's answer: the Persian meaning and one example. */
export const StudyAnswer = ({ card }: { card: Flashcard }) => {
  const { meaning, examples } = card.content;
  return (
    <div className="space-y-2 break-words">
      <Fa className="!text-center text-lg">{meaning}</Fa>
      {examples.length > 0 && (
        <div className="text-sm">
          <ExampleItem example={examples[0]} className="!text-center" faClassName="!text-center" />
        </div>
      )}
    </div>
  );
};

/** What "Read more" adds to a study card: everything StudyAnswer leaves out. */
export const CardDetails = ({ card }: { card: Flashcard }) => (
  <div className="space-y-2 text-sm break-words">
    {card.content.grammar && <Row className="text-gray-400">{card.content.grammar}</Row>}
    <Extras card={card} />
    <Examples items={card.content.examples.slice(1)} />
  </div>
);

/** The whole card, as `translate` prints it. */
const CardView = ({ card }: { card: Flashcard }) => {
  const c = card.content;
  return (
    <div className="space-y-2 border-l-2 border-gray-600 pl-3 max-w-2xl">
      <div className="space-y-1">
        <Row className="text-lg">
          <strong>{card.term}</strong> <span className="text-xs text-gray-500">{card.langName}</span>
        </Row>
        {c.ipa && <Row>🔊 IPA: {c.ipa}</Row>}
        {c.soundsLike && <Row>🗣️ Sounds like: {c.soundsLike}</Row>}
      </div>
      {c.grammar && <Row className="text-gray-400">{c.grammar}</Row>}
      <div>
        <Row className="text-gray-400">Meaning in Persian:</Row>
        <Fa>{c.meaning}</Fa>
      </div>
      <Extras card={card} />
      <Examples items={c.examples} />
    </div>
  );
};

export default CardView;
