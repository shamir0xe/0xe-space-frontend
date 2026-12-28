import Button from "@/components/Button";
import { GeneralAPI } from "@/facades/apiCall";
import { errorMessage } from "@/facades/apiCall/base";
import { KeyValueEntry } from "@/facades/apiCall/general";
import TypeSetterMediator from "@/mediators/TypeSetterMediator";
import { isEditableKey } from "@/commands/SetKeyCMD/keys";
import { useEffect, useState } from "react";

const PREVIEW_CHARS = 60;

/** The first characters of a value on one line, for the overview. */
const preview = (value: string): string => {
  const flat = value.replace(/\s+/g, " ").trim();
  return flat.length > PREVIEW_CHARS ? `${flat.slice(0, PREVIEW_CHARS)}…` : flat;
};

/** Admin only: every key in the store with its visibility, update time and a preview. */
const KeysCMD = (): JSX.Element => {
  const [entries, setEntries] = useState<KeyValueEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    GeneralAPI.listKeys()
      .then(setEntries)
      .catch((e: unknown) => setError(errorMessage(e)));
  }, []);

  if (error) return <div className="text-left text-red-400">Could not list the keys: {error}</div>;
  if (!entries) return <div className="text-left text-gray-400">loading...</div>;
  if (entries.length === 0) return <div className="text-left">No keys yet.</div>;

  return (
    <div className="text-left">
      <ul className="space-y-1">
        {entries.map((e) => (
          <li key={e.key}>
            {isEditableKey(e.key) ? (
              <Button onMouseDown={() => TypeSetterMediator.enter(`set_key ${e.key}`)}>
                <strong>{e.key}</strong>
              </Button>
            ) : (
              <strong className="px-5">{e.key}</strong>
            )}{" "}
            <span className="text-gray-400 text-sm">
              {e.public ? "public" : "private"} · {new Date(e.updated_at).toLocaleString()}
            </span>
            <div className="pl-5 text-sm break-all">{preview(e.value) || <em>(empty)</em>}</div>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-sm text-gray-400">
        Tap a key to edit it. Keys without a button can't be edited from the terminal.
      </p>
    </div>
  );
};

export default KeysCMD;
