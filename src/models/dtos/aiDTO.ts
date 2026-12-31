import { AiReply, AiUsage } from "@/models/ai";

/* eslint-disable @typescript-eslint/no-explicit-any */
export const aiUsageDTO = (data: any): AiUsage => ({
  session: {
    requests: Number(data?.session?.requests ?? 0),
    promptTokens: Number(data?.session?.prompt_tokens ?? 0),
    completionTokens: Number(data?.session?.completion_tokens ?? 0),
    costUsd: Number(data?.session?.cost_usd ?? 0),
  },
  totalCostUsd: Number(data?.total_cost_usd ?? 0),
  limitUsd: data?.limit_usd == null ? null : Number(data.limit_usd),
});

export const aiReplyDTO = (data: any): AiReply => ({
  reply: String(data?.reply ?? ""),
  model: String(data?.model ?? ""),
  costUsd: Number(data?.cost_usd ?? 0),
  usage: aiUsageDTO(data?.usage),
});
/* eslint-enable @typescript-eslint/no-explicit-any */
