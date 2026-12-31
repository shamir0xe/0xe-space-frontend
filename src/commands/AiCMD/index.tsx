import { AiAPI } from "@/facades/apiCall";
import CookiesFacade from "@/facades/cookiesFacade";
import { AiReply, AiUsage } from "@/models/ai";
import Await from "@/commands/LobbyCMD/Await";
import { aiError, budget, shortModel, usd } from "./format";
import { startAiCall } from "./pending";
import { SpinAwait } from "./SpinAwait";

const Reply = ({ reply: { reply, model, costUsd, usage } }: { reply: AiReply }) => (
  <>
    <p dir="auto" className="indent-0 whitespace-pre-wrap break-words">{reply}</p>
    <p className="indent-0 pt-1 text-xs text-gray-500">
      {shortModel(model)} · {usd(costUsd)} · session {usd(usage.session.costUsd)}
      {budget(usage)}
    </p>
  </>
);

/** Spins until the answer arrives, then shows it with what it cost. */
export const AiAnswer = ({ promise }: { promise: Promise<AiReply> }) => (
  <SpinAwait name="ai" promise={promise} error={aiError} render={(reply) => <Reply reply={reply} />} />
);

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
  return <AiAnswer promise={startAiCall((signal) => AiAPI.chat(args.join(" "), signal))} />;
};

export default AiCMD;
