import { AiUsage } from "@/models/ai";

export type Gloss = { text: string; meaning: string };
export type Example = { text: string; translation: string };

/** What the AI filled in for a card. */
export type CardContent = {
  term: string;
  translation: string;
  grammar: string;
  ipa: string;
  soundsLike: string;
  /** Persian. */
  meaning: string;
  usage: Gloss[];
  synonyms: Gloss[];
  antonyms: Gloss[];
  note: string;
  examples: Example[];
};

export type CardState = "new" | "learning" | "review" | "relearning";

export type Flashcard = {
  /** Empty for a translation that wasn't saved. */
  id: string;
  lang: string;
  langName: string;
  term: string;
  sourceLang: string;
  sourceText: string;
  content: CardContent;
  state: CardState | null;
  dueAt: Date | null;
  intervalDays: number;
  reps: number;
  lapses: number;
};

export type Translation = {
  card: Flashcard;
  translation: string;
  saved: boolean;
  /** The user already had the card: nothing was asked or paid. */
  existing: boolean;
  costUsd: number;
  usage: AiUsage;
};

export type Rating = 1 | 2 | 3 | 4;

/** Seconds until the card comes back, for each answer button. */
export type Previews = Record<Rating, number>;

export type StudyCounts = { new: number; learning: number; review: number };

/** Reviews scheduled for after today, and when the first ones can be studied (null without any). */
export type Upcoming = { count: number; nextAt: Date | null };

/** The card to study now (null when nothing is due) and what's left. */
export type StudyStep = {
  card: Flashcard | null;
  previews: Previews | null;
  counts: StudyCounts;
  upcoming: Upcoming;
};
