export enum ChatStates {
  NOT_STARTED = 0,
  IN_PROGRESS = 1,
  SUCCESS = 12345,
  FAILURE = -1,
}

export abstract class Chat {
  state: number = ChatStates.NOT_STARTED;
  history: JSX.Element[] = [<div></div>];
  /** Set by Ctrl+C; a step still waiting on the server must then do nothing. */
  cancelled: boolean = false;

  /** Set by the terminal; a chat calls it when it ends without a typed line. */
  onEnd?: () => void;

  isEnded(): boolean {
    return this.state == ChatStates.SUCCESS || this.state == ChatStates.FAILURE;
  }

  renderHistory(): JSX.Element {
    return (
      <div>
        {this.history.map((value, index) => {
          return (
            <div key={index} className="text-left">
              {value}
            </div>
          );
        })}
      </div>
    );
  }

  /** Ctrl+C: ends the chat and shows the abandoned input followed by ^C. */
  cancel(partial: string = ""): JSX.Element {
    this.cancelled = true;
    this.state = ChatStates.FAILURE;
    this.history.push(<div>{partial}^C</div>);
    return this.renderHistory();
  }

  abstract recieve(line: string): Promise<JSX.Element>;
}
