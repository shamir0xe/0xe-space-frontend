import { GeneralAPI } from "@/facades/apiCall";
import { errorMessage } from "@/facades/apiCall/base";
import { Chat, ChatStates } from "@/helpers/chat/Chat";
import { useEffect, useState } from "react";
import { isEditableKey } from "./keys";
import KeyUsage from "./KeyUsage";


type ValueAreaProps = {
  setGlobalFocus: (focus: boolean) => void;
  onChange: (value: string) => void;
  initialize: () => Promise<string>;
};

const ValueArea = ({
  setGlobalFocus,
  onChange,
  initialize,
}: ValueAreaProps) => {
  const [value, setValue] = useState<string>(""); // State to manage textarea value
  const [editable, setEditable] = useState<boolean>(false);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setValue(e.target.value); // Update the state with the new value
    onChange(e.target.value);
  };

  const handleFocus = (currentFocus: boolean) => {
    if (currentFocus) {
      console.log("Text area Focused!");
    } else {
      console.log("Text area Blured!");
    }
    setGlobalFocus(!currentFocus);
  };

  useEffect(() => {
    initialize()
      .then((value) => {
        console.log("got the prev value");
        setValue(value);
      })
      .catch((error: unknown) => {
        console.log(`error occurred: ${error}`);
      })
      .finally(() => {
        setEditable(true);
      });
  }, []);

  return (
    <div className="p-4">
      <textarea
        className="border border-gray-300 p-2 rounded w-full resize-none focus:outline-none focus:ring-2 focus:ring-orange-500 text-stone-950"
        rows={5} // Number of visible rows
        value={value}
        readOnly={!editable}
        onChange={handleChange}
        placeholder="Type something..."
        onFocus={() => handleFocus(true)} // Triggered when the textarea gains focus
        onBlur={() => handleFocus(false)} // Triggered when the textarea loses focus
      />
    </div>
  );
};

export class SetKeyChat extends Chat {
  key: string;
  setFocus: (focus: boolean) => void;
  value: string = "";
  editor: JSX.Element | null = null;

  constructor(setFocus: (focus: boolean) => void, key: string) {
    super();
    this.key = key;
    this.setFocus = setFocus;
    if (!isEditableKey(key)) {
      this.state = ChatStates.FAILURE;
      this.history.push(<KeyUsage given={key} />);
      return;
    }
    this.editor = (
      <ValueArea
        setGlobalFocus={setFocus}
        initialize={this.initialize.bind(this)}
        onChange={(value) => (this.value = value)}
      />
    );
    this.history.push(this.editor);
  }

  /** The editor goes away with Ctrl+C; nothing is saved. */
  cancel(partial: string = ""): JSX.Element {
    this.history = this.history.filter((entry) => entry !== this.editor);
    return super.cancel(partial);
  }

  async initialize(): Promise<string> {
    try {
      this.value = await GeneralAPI.getKey(this.key);
      return Promise.resolve(this.value);
    } catch (error: unknown) {
      return Promise.reject(`error: ${error}`);
    }
  }

  async recieve(): Promise<JSX.Element> {
    console.log(`recieved ${this.value}`);
    try {
      await GeneralAPI.setKey(this.key, this.value);
      this.history.push(<div>Done</div>);
      this.state = ChatStates.SUCCESS;
    } catch (error: unknown) {
      this.history.push(<div>Failed: {errorMessage(error)}</div>);
      this.state = ChatStates.FAILURE;
    }
    return this.renderHistory();
  }
}
