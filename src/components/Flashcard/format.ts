import { Flashcard } from "@/models/flashcard";

/** Anki-style button labels: "<1m", "6m", "10m", "1d", "4d", "1.2mo", "2.1y". */
export const interval = (seconds: number): string => {
  if (seconds < 60) return "<1m";
  // Each unit goes up to the next once it rounds there: 23.9 hours is "1d", not "24h".
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.round(seconds / 3600);
  if (hours < 24) return `${hours}h`;
  const days = seconds / 86400;
  if (Math.round(days) < 30) return `${Math.round(days)}d`;
  const short = (n: number) => n.toFixed(1).replace(/\.0$/, "");
  if (days < 365) return `${short(days / 30)}mo`;
  return `${short(days / 365)}y`;
};

/** The day of a coming review, in local time: "today at 01:00", "tomorrow", "in 4 days". */
export const reviewDay = (at: Date, now = new Date()): string => {
  // Rounded, as days are 23 or 25 hours long when the clocks change.
  const midnight = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((midnight(at) - midnight(now)) / 86400_000);
  if (days > 1) return `in ${days} days`;
  if (days === 1) return "tomorrow";
  const two = (n: number) => String(n).padStart(2, "0");
  return `today at ${two(at.getHours())}:${two(at.getMinutes())}`;
};

export const RATINGS = [
  { rating: 1, label: "Again", color: "!bg-red-800" },
  { rating: 2, label: "Hard", color: "!bg-amber-700" },
  { rating: 3, label: "Good", color: "!bg-emerald-700" },
  { rating: 4, label: "Easy", color: "!bg-sky-700" },
] as const;

/** Whether a card has more to show than its study card does at first. */
export const hasDetails = ({ content: c }: Flashcard): boolean =>
  Boolean(c.grammar || c.note) || c.usage.length + c.synonyms.length + c.antonyms.length > 0 || c.examples.length > 1;
