import { FlashcardAPI } from "@/facades/apiCall";
import CookiesFacade from "@/facades/cookiesFacade";
import { Translation } from "@/models/flashcard";
import CardView from "@/components/Flashcard/CardView";
import { aiError, budget, usd } from "@/commands/AiCMD/format";
import { startAiCall } from "@/commands/AiCMD/pending";
import { SpinAwait } from "@/commands/AiCMD/SpinAwait";
import { parseTranslateArgs } from "./args";

const USAGE = (
  <div className="text-left">
    <p className="indent-0">usage: translate [--from &lt;lang&gt;] [--to &lt;lang&gt;] [--no-card] &lt;word or phrase&gt;</p>
    <p className="indent-0 text-gray-400">
      English to Persian by default, e.g. translate --from persian --to german خانه. Each translation becomes one of
      your flash cards (practice them with flash-card). Login required.
    </p>
  </div>
);

const status = (t: Translation) => {
  if (!t.saved) return "Not saved (--no-card)";
  if (t.existing) return "Already one of your cards";
  return "Saved as a new flash card";
};

const Result = ({ t }: { t: Translation }) => (
  <div className="space-y-2">
    {t.translation && t.card.term !== t.translation && (
      <p dir="auto" className="indent-0">
        <span className="text-gray-400">→</span> {t.translation}
      </p>
    )}
    <CardView card={t.card} />
    <p className="indent-0 text-xs text-gray-500">
      {status(t)}
      {t.costUsd > 0 ? ` · ${usd(t.costUsd)} · session ${usd(t.usage.session.costUsd)}` : " · free"}
      {budget(t.usage)}
    </p>
  </div>
);

const translateError = (e: unknown) => aiError(e).replace(/^ai: /, "translate: ");

/** translate [--from x] [--to y] [--no-card] <text>: a card filled in by the AI. */
const TranslateCMD = (...args: string[]): JSX.Element => {
  if (args.length === 0) return USAGE;
  const parsed = parseTranslateArgs(args);
  if (typeof parsed === "string") return <div className="text-left text-red-400">translate: {parsed}</div>;
  if (!CookiesFacade.readToken()) {
    return <div className="text-left text-red-400">translate: log in first (login or register)</div>;
  }
  const promise = startAiCall((signal) =>
    FlashcardAPI.translate(parsed.text, { from: parsed.from, to: parsed.to, save: parsed.save, signal }),
  );
  return <SpinAwait name="translate" promise={promise} error={translateError} render={(t) => <Result t={t} />} />;
};

export default TranslateCMD;
