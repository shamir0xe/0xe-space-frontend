import { Chat, ChatStates } from "@/helpers/chat/Chat";
import { StudySession } from "./session";
import StudyView from "./StudyView";

/** Keeps the prompt for the study session until it's over (Enter after the last card, q or Ctrl+C). */
export class StudyChat extends Chat {
  session: StudySession;

  constructor(session: StudySession) {
    super();
    this.session = session;
    this.state = ChatStates.IN_PROGRESS;
    this.history = [<StudyView session={session} />];
  }

  async recieve(line: string): Promise<JSX.Element> {
    if (this.session.finished) {
      this.state = ChatStates.SUCCESS;
      return this.renderHistory();
    }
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
