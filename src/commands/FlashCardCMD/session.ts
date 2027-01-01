import { FlashcardAPI } from "@/facades/apiCall";
import { hasDetails } from "@/components/Flashcard/format";
import { errorMessage } from "@/facades/apiCall/base";
import { Flashcard, Previews, Rating, StudyCounts } from "@/models/flashcard";

export type StudyState = {
  status: "loading" | "card" | "done" | "error" | "ended";
  card: Flashcard | null;
  previews: Previews | null;
  counts: StudyCounts;
  /** The back is shown. */
  revealed: boolean;
  /** "Read more": the card also shows its details. */
  expanded: boolean;
  /** An answer is being sent. */
  busy: boolean;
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
    revealed: false, expanded: false, busy: false, reviewed: 0, error: "", hint: "",
  };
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
      if (this.state.status !== "ended") this.set({ status: "error", error: errorMessage(e) });
    }
  }

  reveal() {
    if (this.state.status === "card" && !this.state.revealed) this.set({ revealed: true, hint: "" });
  }

  /** Opens or closes the details of a revealed card. */
  toggleDetails() {
    const { status, card, revealed, expanded } = this.state;
    if (status !== "card" || !card || !revealed) return;
    if (!hasDetails(card)) return this.set({ hint: "this card has no more details" });
    this.set({ expanded: !expanded, hint: "" });
  }

  async rate(rating: Rating) {
    const { status, card, revealed, busy } = this.state;
    if (status !== "card" || !card || !revealed || busy) return;
    this.set({ busy: true, hint: "" });
    try {
      const step = await FlashcardAPI.review(card.id, rating);
      if (this.state.status === "ended") return;
      this.set({
        ...step, status: step.card ? "card" : "done", revealed: false, expanded: false, busy: false,
        reviewed: this.state.reviewed + 1,
      });
    } catch (e) {
      if (this.state.status !== "ended") this.set({ busy: false, hint: `couldn't save the answer: ${errorMessage(e)}` });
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
    if (this.state.status !== "card") return;
    if (!this.state.revealed) {
      if (typed === "") return this.reveal();
      return this.set({ hint: "press Enter to show the answer" });
    }
    if (typed === "m" || typed === "more") return this.toggleDetails();
    if (typed === "") return this.rate(3);
    if (/^[1-4]$/.test(typed)) return this.rate(Number(typed) as Rating);
    this.set({ hint: "1 again · 2 hard · 3 good · 4 easy (Enter = good), m for more, q to quit" });
  }
}
