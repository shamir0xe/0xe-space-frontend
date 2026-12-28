import { ReactNode, useEffect, useState } from "react";
import { errorMessage } from "@/facades/apiCall/base";

type AwaitProps<T> = {
  /** Started by the command itself, so it runs exactly once. */
  promise: Promise<T>;
  render: (value: T) => ReactNode;
};

/** Shows "..." until the promise settles, then its result or error. */
const Await = <T,>({ promise, render }: AwaitProps<T>) => {
  const [state, setState] = useState<{ value?: T; error?: string; done: boolean }>({ done: false });
  useEffect(() => {
    let live = true;
    promise.then(
      (value) => live && setState({ value, done: true }),
      (e) => live && setState({ error: errorMessage(e), done: true }),
    );
    return () => {
      live = false;
    };
  }, [promise]);
  if (!state.done) return <div className="text-left text-gray-400">...</div>;
  if (state.error !== undefined) return <div className="text-left text-red-400">{state.error}</div>;
  return <div className="text-left">{render(state.value as T)}</div>;
};

export default Await;
