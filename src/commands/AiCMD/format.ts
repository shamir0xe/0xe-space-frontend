import { ApiError, errorMessage } from "@/facades/apiCall/base";

/** "$0.0004" or "$0.50": costs under a cent keep 4 decimals. */
export const usd = (n: number): string => {
  if (n === 0) return "$0";
  if (n < 0.0001) return "<$0.0001";
  return `$${n.toFixed(n < 0.01 ? 4 : 2)}`;
};

/** "openai/gpt-4.1-mini-2025-04-14" → "gpt-4.1-mini-2025-04-14". */
export const shortModel = (model: string): string => model.slice(model.indexOf("/") + 1);

/** The spinner shown while waiting for the answer. */
export const SPINNER = ["|", "/", "-", "\\"];

/** The error line for a failed question. */
export const aiError = (e: unknown): string => {
  if (e instanceof ApiError) {
    if (e.status === 401) return "ai: your session has expired, log in again";
    if (e.code === "rate_limited") return "ai: too many questions, wait a minute";
    if (e.code === "ai_budget_exceeded") return "ai: you have used up your AI budget";
  }
  return `ai: ${errorMessage(e)}`;
};
