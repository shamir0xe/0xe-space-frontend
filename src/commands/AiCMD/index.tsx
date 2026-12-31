import { useEffect, useState } from "react";
import { AiAPI } from "@/facades/apiCall";
import CookiesFacade from "@/facades/cookiesFacade";
import { AiReply, AiUsage } from "@/models/ai";
import Await from "@/commands/LobbyCMD/Await";
import { aiError, shortModel, SPINNER, usd } from "./format";
import { trackAiRequest, untrackAiRequest } from "./pending";

const SPIN_MS = 120;

const isAbort = (e: unknown) => e instanceof DOMException && e.name === "AbortError";

const budget = (u: AiUsage) => (u.limitUsd === null ? "" : ` · ${usd(u.totalCostUsd)} of ${usd(u.limitUsd)} used`);

const Spinner = () => {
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

type State =
  | { status: "waiting" }
  | { status: "done"; reply: AiReply }
  | { status: "cancelled" }
  | { status: "failed"; error: string };

/** Spins until the answer arrives, then shows it with what it cost. */
export const AiAnswer = ({ promise }: { promise: Promise<AiReply> }) => {
  const [state, setState] = useState<State>({ status: "waiting" });
  useEffect(() => {
    let live = true;
    promise.then(
      (reply) => live && setState({ status: "done", reply }),
      (e) => live && setState(isAbort(e) ? { status: "cancelled" } : { status: "failed", error: aiError(e) }),
    );
    return () => {
      live = false;
    };
  }, [promise]);

  switch (state.status) {
    case "waiting":
      return (
        <div className="text-left">
          <Spinner />
        </div>
      );
    case "cancelled":
      return <div className="text-left text-gray-400">ai: cancelled</div>;
    case "failed":
      return <div className="text-left text-red-400">{state.error}</div>;
    case "done": {
      const { reply, model, costUsd, usage } = state.reply;
      return (
        <div className="text-left">
          <p dir="auto" className="indent-0 whitespace-pre-wrap break-words">{reply}</p>
          <p className="indent-0 pt-1 text-xs text-gray-500">
            {shortModel(model)} · {usd(costUsd)} · session {usd(usage.session.costUsd)}
            {budget(usage)}
          </p>
        </div>
      );
    }
  }
};

const UsageLine = ({ u }: { u: AiUsage }) => (
  <span>
    This session: {u.session.requests} question{u.session.requests === 1 ? "" : "s"}, {usd(u.session.costUsd)}
    {u.limitUsd === null ? ` · total ${usd(u.totalCostUsd)}` : budget(u)}
  </span>
);

const USAGE = (
  <div className="text-left">
    <p className="indent-0">usage: ai &lt;question&gt; | ai --usage</p>
    <p className="indent-0 text-gray-400">Asks the AI; it remembers this session&apos;s questions. Login required.</p>
  </div>
);

/** ai <question>: asks the backend's AI; ai --usage: what this session spent. */
const AiCMD = (...args: string[]): JSX.Element => {
  if (args.length === 0) return USAGE;
  if (!CookiesFacade.readToken()) {
    return <div className="text-left text-red-400">ai: log in first (login or register)</div>;
  }
  if (args.length === 1 && args[0] === "--usage") {
    return <Await promise={AiAPI.usage()} render={(u) => <UsageLine u={u} />} />;
  }
  // Started here, once per command: a re-render must not ask (and pay) again.
  const controller = trackAiRequest();
  const promise = AiAPI.chat(args.join(" "), controller.signal);
  promise.then(
    () => untrackAiRequest(controller),
    () => untrackAiRequest(controller),
  );
  return <AiAnswer promise={promise} />;
};

export default AiCMD;
