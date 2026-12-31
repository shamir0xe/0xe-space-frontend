import { ReactNode, useEffect, useState } from "react";
import { SPINNER } from "./format";

const SPIN_MS = 120;

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

export const Spinner = () => {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setFrame((f) => (f + 1) % SPINNER.length), SPIN_MS);
    return () => clearInterval(id);
  }, []);
  return (
    <span className="text-gray-400" aria-label="waiting for the answer">
      {SPINNER[frame]}
    </span>
  );
};

type State<T> =
  | { status: "waiting" }
  | { status: "done"; value: T }
  | { status: "cancelled" }
  | { status: "failed"; error: string };

type SpinAwaitProps<T> = {
  promise: Promise<T>;
  render: (value: T) => ReactNode;
  /** The error line for a failure. */
  error: (e: unknown) => string;
  /** The command's name, for "<name>: cancelled". */
  name: string;
};

/** Spins until an AI call settles, then shows its result; Ctrl+C shows "cancelled". */
export const SpinAwait = <T,>({ promise, render, error, name }: SpinAwaitProps<T>) => {
  const [state, setState] = useState<State<T>>({ status: "waiting" });
  useEffect(() => {
    let live = true;
    promise.then(
      (value) => live && setState({ status: "done", value }),
      (e) => live && setState(isAbort(e) ? { status: "cancelled" } : { status: "failed", error: error(e) }),
    );
    return () => {
      live = false;
    };
  }, [promise, error]);

  switch (state.status) {
    case "waiting":
      return (
        <div className="text-left">
          <Spinner />
        </div>
      );
    case "cancelled":
      return <div className="text-left text-gray-400">{name}: cancelled</div>;
    case "failed":
      return <div className="text-left text-red-400">{state.error}</div>;
    case "done":
      return <div className="text-left">{render(state.value)}</div>;
  }
};
