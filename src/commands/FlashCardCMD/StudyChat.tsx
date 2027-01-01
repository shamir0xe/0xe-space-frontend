import { Chat, ChatStates } from "@/helpers/chat/Chat";
import { StudySession } from "./session";
import StudyView from "./StudyView";

/** Keeps the prompt for the study session until it's over (the last card answered, an error, q or Ctrl+C). */
export class StudyChat extends Chat {
  session: StudySession;

  constructor(session: StudySession) {
    super();
    this.session = session;
    this.state = ChatStates.IN_PROGRESS;
    this.history = [<StudyView session={session} />];
    // The last answer arrives after its line or click: end the chat then. q and
    // Ctrl+C ("ended") end it below.
    const unsubscribe = session.subscribe(() => {
      if (!session.finished) return;
      unsubscribe();
      if (session.state.status === "ended") return;
      this.state = ChatStates.SUCCESS;
      this.onEnd?.();
    });
  }

  async recieve(line: string): Promise<JSX.Element> {
    // Not awaited: the view follows the session by itself, and a slow answer
    // finishing after q would end this chat a second time.
    void this.session.input(line);
    if (this.session.state.status === "ended") this.state = ChatStates.SUCCESS;
    return this.renderHistory();
  }

  cancel(partial: string = ""): JSX.Element {
    this.session.end();
    return super.cancel(partial);
  }
}
