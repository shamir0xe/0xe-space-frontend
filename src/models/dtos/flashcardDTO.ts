/* eslint-disable @typescript-eslint/no-explicit-any */
import { CardContent, Example, Flashcard, Gloss, StudyStep, Translation } from "@/models/flashcard";
import { aiUsageDTO } from "./aiDTO";

const str = (v: any): string => (typeof v === "string" ? v : "");
const glosses = (v: any): Gloss[] =>
  Array.isArray(v) ? v.map((g) => ({ text: str(g?.text), meaning: str(g?.meaning) })).filter((g) => g.text) : [];
const examples = (v: any): Example[] =>
  Array.isArray(v)
    ? v.map((e) => ({ text: str(e?.text), translation: str(e?.translation) })).filter((e) => e.text)
    : [];

export const contentDTO = (data: any): CardContent => ({
  term: str(data?.term),
  translation: str(data?.translation),
  grammar: str(data?.grammar),
  ipa: str(data?.ipa),
  soundsLike: str(data?.sounds_like),
  meaning: str(data?.meaning),
  usage: glosses(data?.usage),
  synonyms: glosses(data?.synonyms),
  antonyms: glosses(data?.antonyms),
  note: str(data?.note),
  examples: examples(data?.examples),
});

export const flashcardDTO = (data: any): Flashcard => ({
  id: str(data?.id),
  lang: str(data?.lang),
  langName: str(data?.lang_name) || str(data?.lang),
  term: str(data?.term),
  sourceLang: str(data?.source_lang),
  sourceText: str(data?.source_text),
  content: contentDTO(data?.content),
  state: data?.state || null,
  dueAt: data?.due_at ? new Date(data.due_at) : null,
  intervalDays: Number(data?.interval_days ?? 0),
  reps: Number(data?.reps ?? 0),
  lapses: Number(data?.lapses ?? 0),
});

export const translationDTO = (data: any): Translation => ({
  card: flashcardDTO(data?.card),
  translation: str(data?.translation),
  saved: Boolean(data?.saved),
  existing: Boolean(data?.existing),
  costUsd: Number(data?.cost_usd ?? 0),
  usage: aiUsageDTO(data?.usage),
});

export const studyStepDTO = (data: any): StudyStep => ({
  card: data?.card ? flashcardDTO(data.card) : null,
  previews: data?.previews
    ? { 1: Number(data.previews.again), 2: Number(data.previews.hard), 3: Number(data.previews.good), 4: Number(data.previews.easy) }
    : null,
  counts: {
    new: Number(data?.counts?.new ?? 0),
    learning: Number(data?.counts?.learning ?? 0),
    review: Number(data?.counts?.review ?? 0),
  },
  upcoming: {
    count: Number(data?.upcoming?.count ?? 0),
    nextAt: data?.upcoming?.next_at ? new Date(data.upcoming.next_at) : null,
  },
});
/* eslint-enable @typescript-eslint/no-explicit-any */
