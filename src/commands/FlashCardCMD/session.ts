import { FlashcardAPI } from "@/facades/apiCall";
import { hasDetails } from "@/components/Flashcard/format";
import { ApiError, errorMessage } from "@/facades/apiCall/base";
import { Flashcard, Previews, Rating, StudyCounts, StudyStep, Upcoming } from "@/models/flashcard";

/** No usable reply (offline, timed out, server trouble): what was sent may or may not have arrived. */
const isConnectionProblem = (e: unknown) => !(e instanceof ApiError) || e.status >= 500;

export type StudyState = {
  status: "loading" | "offline" | "card" | "done" | "error" | "ended";
  card: Flashcard | null;
  previews: Previews | null;
  counts: StudyCounts;
  upcoming: Upcoming;
  /** The back is shown. */
  revealed: boolean;
  /** "Read more": the card also shows its details. */
  expanded: boolean;
  /** An answer is being sent: nothing can be pressed. */
  busy: boolean;
  /** Sending the answer failed; retry() sorts it out. */
  failed: boolean;
  reviewed: number;
  error: string;
  hint: string;
};

/**
 * One flash-card study session. The card on screen (buttons) and the prompt
 * (typed keys) both drive it, and the view re-renders on every change.
 */
export class StudySession {
  state: StudyState = {
    status: "loading", card: null, previews: null, counts: { new: 0, learning: 0, review: 0 },
    upcoming: { count: 0, nextAt: null },
    revealed: false, expanded: false, busy: false, failed: false, reviewed: 0, error: "", hint: "",
  };
  /** The answer given to the card on screen, kept for retry(). */
  private answer: Rating | null = null;
  private listeners = new Set<() => void>();

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  };

  getState = () => this.state;

  private set(patch: Partial<StudyState>) {
    this.state = { ...this.state, ...patch };
    this.listeners.forEach((fn) => fn());
  }

  get finished() {
    return this.state.status === "done" || this.state.status === "error" || this.state.status === "ended";
  }

  async start() {
    try {
      const step = await FlashcardAPI.next();
      if (this.state.status === "ended") return;
      this.set({ ...step, status: step.card ? "card" : "done" });
    } catch (e) {
      if (this.state.status === "ended") return;
      this.set(isConnectionProblem(e) ? { status: "offline" } : { status: "error", error: errorMessage(e) });
    }
  }

  reveal() {
    if (this.state.status === "card" && !this.state.revealed) this.set({ revealed: true, hint: "" });
  }

  /** Opens or closes the details of a revealed card. */
  toggleDetails() {
    const { status, card, revealed, expanded, busy } = this.state;
    if (status !== "card" || !card || !revealed || busy) return;
    if (!hasDetails(card)) return this.set({ hint: "this card has no more details" });
    this.set({ expanded: !expanded, hint: "" });
  }

  async rate(rating: Rating) {
    const { status, card, revealed, busy, failed } = this.state;
    if (status !== "card" || !card || !revealed || busy || failed) return;
    this.answer = rating;
    await this.send(() => FlashcardAPI.review(card.id, rating));
  }

  /** Try again, after a connection problem. */
  async retry() {
    const { status, card, busy, failed } = this.state;
    if (status === "offline") {
      this.set({ status: "loading" });
      return this.start();
    }
    const rating = this.answer;
    if (status !== "card" || !card || !failed || busy || !rating) return;
    await this.send(async () => {
      // The answer may have arrived with only the reply lost. Sending it again
      // would rate the card twice, so look first: every answer adds to reps.
      const next = await FlashcardAPI.next();
      const notSaved = next.card?.id === card.id && next.card.reps === card.reps;
      return notSaved ? FlashcardAPI.review(card.id, rating) : next;
    });
  }

  /** Runs the request that answers the card, and shows the next one. */
  private async send(request: () => Promise<StudyStep>) {
    this.set({ busy: true, failed: false, hint: "" });
    try {
      const { card, previews, counts, upcoming } = await request();
      if (this.state.status === "ended") return;
      this.set({
        card, previews, counts, upcoming, status: card ? "card" : "done", revealed: false, expanded: false, busy: false,
        reviewed: this.state.reviewed + 1,
      });
    } catch (e) {
      if (this.state.status === "ended") return;
      this.set(isConnectionProblem(e) ? { busy: false, failed: true } : { busy: false, hint: errorMessage(e) });
    }
  }

  /** Stops the session (q or Ctrl+C); the buttons stop working. */
  end() {
    if (!this.finished) this.set({ status: "ended" });
  }

  /** A line typed at the prompt: Enter flips, then Enter is Good; 1-4 rate; m shows more; q quits. */
  async input(line: string) {
    const typed = line.trim().toLowerCase();
    if (typed === "q" || typed === "quit") return this.end();
    if (this.state.status === "offline" && typed === "") return this.retry();
    if (this.state.status !== "card" || this.state.busy) return;
    if (!this.state.revealed) {
      if (typed === "") return this.reveal();
      return this.set({ hint: "press Enter to show the answer" });
    }
    if (typed === "m" || typed === "more") return this.toggleDetails();
    if (this.state.failed) {
      if (typed === "") return this.retry();
      return this.set({ hint: "press Enter to try again" });
    }
    if (typed === "") return this.rate(3);
    if (/^[1-4]$/.test(typed)) return this.rate(Number(typed) as Rating);
    this.set({ hint: "1 again · 2 hard · 3 good · 4 easy (Enter = good), m for more, q to quit" });
  }
}
