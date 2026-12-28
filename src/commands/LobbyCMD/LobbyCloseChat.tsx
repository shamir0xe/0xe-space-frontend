import { LobbyAPI } from "@/facades/apiCall";
import { errorMessage } from "@/facades/apiCall/base";
import { Chat, ChatStates } from "@/helpers/chat/Chat";

/** Closing is permanent, so it asks for the lobby's name first (Ctrl+C cancels). */
export class LobbyCloseChat extends Chat {
  name: string;

  constructor(name: string) {
    super();
    this.name = name.toLowerCase();
    this.history = [
      <div>
        Closing <strong>{this.name}</strong> is permanent: nobody can write there anymore.
        Type its name to confirm:
      </div>,
    ];
  }

  async recieve(line: string): Promise<JSX.Element> {
    const typed = line.trim().toLowerCase();
    this.history.push(<div>{typed}</div>);
    if (typed !== this.name) {
      this.history.push(<div>The name doesn't match; nothing was closed.</div>);
      this.state = ChatStates.FAILURE;
      return this.renderHistory();
    }
    try {
      await LobbyAPI.close(this.name);
      if (this.cancelled) return this.renderHistory();
      this.history.push(<div>{this.name} is closed.</div>);
      this.state = ChatStates.SUCCESS;
    } catch (error) {
      if (this.cancelled) return this.renderHistory();
      this.history.push(<div>Failed: {errorMessage(error)}</div>);
      this.state = ChatStates.FAILURE;
    }
    return this.renderHistory();
  }
}
