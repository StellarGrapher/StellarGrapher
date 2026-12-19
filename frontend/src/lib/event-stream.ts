import { EVENT_PAGE_SIZE } from "./contract-lists";
import { logger } from "./logger";
import { getContractEventsPage, type ContractEventsPage } from "./soroban";

/** How often an open stream looks for newly indexed events. */
export const STREAM_POLL_MS = 3_000;
/** Streams end after this long, so abandoned ones can't pile up; EventSource reconnects. */
export const STREAM_MAX_AGE_MS = 5 * 60_000;
/** How long EventSource waits before reconnecting. */
const RECONNECT_MS = 1_000;

export function getStreamPage(contractId: string): Promise<ContractEventsPage> {
  return getContractEventsPage(contractId, { limit: EVENT_PAGE_SIZE });
}

/**
 * A Server-Sent Events body that sends the contract's latest events on connect
 * and again whenever that page changes. Sending the page rather than only the
 * new rows means a client that reconnects can't have missed any.
 */
export function contractEventStream(
  contractId: string,
  initial: ContractEventsPage,
  signal: AbortSignal
): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  const startedAt = Date.now();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;
  let lastIds: string | null = null;

  return new ReadableStream<Uint8Array>({
    start(controller) {
      const stop = () => {
        if (stopped) return;
        stopped = true;
        clearTimeout(timer);
        controller.close();
      };

      const send = ({ items, nextCursor }: ContractEventsPage) => {
        const ids = items.map((event) => event.id).join();
        // A comment keeps proxies from dropping an idle connection.
        const message =
          ids === lastIds
            ? ": keep-alive\n\n"
            : `event: events\ndata: ${JSON.stringify({ events: items, nextCursor })}\n\n`;
        lastIds = ids;
        controller.enqueue(encoder.encode(message));
      };

      const poll = async () => {
        try {
          const page = await getStreamPage(contractId);
          if (stopped) return;
          send(page);
        } catch (err) {
          if (stopped) return;
          logger.error("[events] stream lookup failed", err);
          stop();
          return;
        }
        if (Date.now() - startedAt >= STREAM_MAX_AGE_MS) stop();
        else timer = setTimeout(poll, STREAM_POLL_MS);
      };

      if (signal.aborted) return stop();
      signal.addEventListener("abort", stop, { once: true });
      controller.enqueue(encoder.encode(`retry: ${RECONNECT_MS}\n\n`));
      send(initial);
      timer = setTimeout(poll, STREAM_POLL_MS);
    },
    cancel() {
      stopped = true;
      clearTimeout(timer);
    },
  });
}
