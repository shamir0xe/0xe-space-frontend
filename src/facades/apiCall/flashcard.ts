import { Flashcard, Rating, StudyStep, Translation } from "@/models/flashcard";
import Page from "@/models/page";
import pageDTO from "@/models/dtos/pageDTO";
import { flashcardDTO, studyStepDTO, translationDTO } from "@/models/dtos/flashcardDTO";
import BaseAPI from "./base";

export type TranslateOptions = {
  from?: string;
  to?: string;
  /** false: translate without making a card. */
  save?: boolean;
  signal?: AbortSignal;
};

export class FlashcardAPI extends BaseAPI {
  /** Translates text (English → Persian by default) into a card of the user's. */
  static async translate(text: string, { from, to, save, signal }: TranslateOptions = {}): Promise<Translation> {
    return translationDTO(await this.post("/translate", { text, from, to, save }, signal));
  }

  static async next(): Promise<StudyStep> {
    return studyStepDTO(await this.get("/flashcards/next"));
  }

  /** Answers the card and returns what to study next. */
  static async review(id: string, rating: Rating): Promise<StudyStep> {
    return studyStepDTO(await this.post(`/flashcards/${encodeURIComponent(id)}/review`, { rating }));
  }

  static async list(page = 1, pageSize = 20): Promise<Page<Flashcard>> {
    return pageDTO(await this.get("/flashcards", { page, page_size: pageSize }), flashcardDTO);
  }

  /** Deletes the user's cards with this term; resolves to how many. */
  static async remove(term: string): Promise<number> {
    const data = await this.request<{ deleted?: number }>("DELETE", "/flashcards", { query: { term } });
    return Number(data?.deleted ?? 0);
  }
}
