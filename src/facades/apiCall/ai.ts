import { AiReply, AiUsage } from "@/models/ai";
import { aiReplyDTO, aiUsageDTO } from "@/models/dtos/aiDTO";
import BaseAPI from "./base";

export class AiAPI extends BaseAPI {
  /** Asks the AI; the session's earlier questions and answers go along on the server. */
  static async chat(message: string, signal?: AbortSignal): Promise<AiReply> {
    return aiReplyDTO(await this.post("/ai/chat", { message }, signal));
  }

  /** This session's spending, the user's total and cap. */
  static async usage(): Promise<AiUsage> {
    return aiUsageDTO(await this.get("/ai/usage"));
  }
}
