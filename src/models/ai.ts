/** What a login session spent on the AI, and the user's cap. */
export type AiUsage = {
  session: {
    requests: number;
    promptTokens: number;
    completionTokens: number;
    costUsd: number;
  };
  totalCostUsd: number;
  /** null: no cap (admins). */
  limitUsd: number | null;
};

export type AiReply = {
  reply: string;
  model: string;
  costUsd: number;
  usage: AiUsage;
};
