import type { ContractEvent } from "@/types";

/**
 * Narrows events to those with a topic containing `query`, ignoring case. Only
 * topic[0], conventionally the event name, is checked unless `anyTopic` is set.
 * A blank query keeps every event.
 */
export function filterEventsByTopic(
  events: ContractEvent[],
  query: string,
  anyTopic = false,
): ContractEvent[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return events;
  return events.filter((event) =>
    (anyTopic ? event.topic : event.topic.slice(0, 1)).some((topic) =>
      topic.toLowerCase().includes(needle),
    ),
  );
}
