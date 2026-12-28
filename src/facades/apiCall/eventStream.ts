/** One server-sent event: its name and JSON-decoded data. */
export type StreamEvent = { event: string; data: unknown };

/**
 * Incremental parser of a text/event-stream body. Feed it chunks as they
 * arrive; it returns the events completed so far and keeps the rest.
 */
export const createSSEParser = () => {
  let buffer = "";
  return (chunk: string): StreamEvent[] => {
    buffer += chunk.replace(/\r\n?/g, "\n");
    const events: StreamEvent[] = [];
    let end: number;
    while ((end = buffer.indexOf("\n\n")) !== -1) {
      const block = buffer.slice(0, end);
      buffer = buffer.slice(end + 2);
      let event = "message";
      const data: string[] = [];
      for (const line of block.split("\n")) {
        if (line === "" || line.startsWith(":")) continue; // comments: heartbeats
        const colon = line.indexOf(":");
        const field = colon === -1 ? line : line.slice(0, colon);
        let value = colon === -1 ? "" : line.slice(colon + 1);
        if (value.startsWith(" ")) value = value.slice(1);
        if (field === "event") event = value;
        else if (field === "data") data.push(value);
      }
      if (data.length === 0) continue;
      const text = data.join("\n");
      let parsed: unknown = text;
      try {
        parsed = JSON.parse(text);
      } catch {
        // not JSON: keep the text
      }
      events.push({ event, data: parsed });
    }
    return events;
  };
};

export type StreamOptions = {
  headers: () => Record<string, string>;
  onEvent: (e: StreamEvent) => void;
  /** Called on every (re)connection, after its "ready" event. */
  onOpen?: () => void;
  /** A response that won't get better by retrying (401, 403, 404). */
  onFatal?: (status: number) => void;
  /** Delay before reconnecting; doubles up to 30 s while failing. */
  retryMs?: number;
};

/**
 * Reads a server-sent event stream with fetch (EventSource can't send the
 * Authorization header) and reconnects when it drops. Returns a stop function.
 */
export const openEventStream = (url: string, options: StreamOptions): (() => void) => {
  const { headers, onEvent, onOpen, onFatal, retryMs = 2000 } = options;
  const controller = new AbortController();
  let stopped = false;
  let delay = retryMs;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const connect = async () => {
    try {
      const response = await fetch(url, {
        headers: { ...headers(), Accept: "text/event-stream" },
        signal: controller.signal,
      });
      if ([401, 403, 404].includes(response.status)) {
        stopped = true;
        onFatal?.(response.status);
        return;
      }
      if (!response.ok || !response.body) throw new Error(`stream: ${response.status}`);
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      const parse = createSSEParser();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        for (const e of parse(decoder.decode(value, { stream: true }))) {
          if (e.event === "ready") {
            delay = retryMs;
            onOpen?.();
          } else {
            onEvent(e);
          }
        }
      }
    } catch {
      // dropped or failed: retry below unless stopped
    }
    if (stopped) return;
    timer = setTimeout(connect, delay);
    delay = Math.min(delay * 2, 30_000);
  };
  connect();

  return () => {
    stopped = true;
    clearTimeout(timer);
    controller.abort();
  };
};
