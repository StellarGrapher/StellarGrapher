import type { ContractEvent } from "@/types";

/** Most `topic` filters one event query may carry, to keep requests bounded. */
export const MAX_EVENT_FILTERS = 5;
/** Longest accepted `topic` filter value. */
export const MAX_EVENT_FILTER_LENGTH = 128;

/**
 * Read repeated `topic` query parameters. `error` describes a request with more
 * than MAX_EVENT_FILTERS filters, or a blank or oversized one.
 */
export function parseEventFilters(url: URL): { filters: string[]; error?: string } {
  const filters = url.searchParams.getAll("topic");
  if (filters.length > MAX_EVENT_FILTERS) {
    return { filters: [], error: `At most ${MAX_EVENT_FILTERS} topic filters are allowed` };
  }
  for (const filter of filters) {
    if (!filter.trim() || filter.length > MAX_EVENT_FILTER_LENGTH) {
      return {
        filters: [],
        error: `Each topic filter must be 1 to ${MAX_EVENT_FILTER_LENGTH} characters`,
      };
    }
  }
  return { filters };
}

/** Keeps events matching any of `filters`; no filters keeps every event. */
export function filterEventsByTopics(events: ContractEvent[], filters: string[]): ContractEvent[] {
  if (filters.length === 0) return events;
  return events.filter((event) =>
    filters.some((filter) => filterEventsByTopic([event], filter).length > 0),
  );
}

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
