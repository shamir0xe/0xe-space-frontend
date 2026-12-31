/** The AI questions still waiting for an answer, so Ctrl+C can cancel them. */
const pending = new Set<AbortController>();

export const trackAiRequest = (): AbortController => {
  const controller = new AbortController();
  pending.add(controller);
  return controller;
};

export const untrackAiRequest = (controller: AbortController) => {
  pending.delete(controller);
};

/** Cancels every waiting question; true if there was one. */
export const cancelAiRequests = (): boolean => {
  const had = pending.size > 0;
  pending.forEach((c) => c.abort());
  pending.clear();
  return had;
};
