"use client";

import { useCallback, useEffect, useState } from "react";
import EventLog from "./EventLog";
import SectionHeader from "./SectionHeader";
import EmptyState from "./EmptyState";
import RefreshButton from "./RefreshButton";
import { useLiveRefresh } from "@/hooks/useLiveRefresh";
import { filterEventsByTopic } from "@/lib/event-filter";
import type { ContractEvent, ContractEventSpec } from "@/types";
import { apiErrorMessage } from "@/lib/api-error-message";
<<<<<<< HEAD
=======

/** Polling interval while the event stream is unsupported or down. */
const STREAM_FALLBACK_POLL_MS = 6_000;
/** Delay before reopening a stream the browser has given up on. */
const STREAM_RETRY_MS = 15_000;

type EventsResult = { events: ContractEvent[]; nextCursor: string | null } | { error: string };

async function fetchEvents(contractId: string, limit: number): Promise<EventsResult> {
  try {
    const res = await fetch(`/api/contract/${contractId}/events?limit=${limit}`);
    const data = await res.json();
    if (!res.ok || data.error) {
      return { error: apiErrorMessage(data) ?? "The RPC node rejected the request." };
    }
    return { events: data.events, nextCursor: data.nextCursor ?? null };
  } catch {
    return { error: "The events API could not be reached." };
  }
}
>>>>>>> origin/main

interface Props {
  contractId: string;
  initialEvents: ContractEvent[];
  initialNextCursor: string | null;
  /** Set when the initial server-side lookup failed; distinct from an empty result. */
  initialError?: string | null;
  /** Page size the list is fetched with, used to tell when the RPC fallback is capped. */
  limit: number;
  /** True when no indexer is configured, so the events come from the RPC node. */
  rpcFallback: boolean;
  /** Event declarations from the contract spec, used to name and label events. */
  specs?: ContractEventSpec[];
  title: string;
  /** Polling interval when there is no indexer to stream from. */
  intervalMs?: number;
  stickyHeader?: boolean;
  exportCsv?: boolean;
}

export default function LiveEventLog({
  contractId,
  initialEvents,
  initialNextCursor,
  initialError = null,
  limit,
  rpcFallback,
  specs,
  title,
  intervalMs = 15_000,
  stickyHeader = false,
  exportCsv = false,
}: Props) {
  const [events, setEvents] = useState(initialEvents);
  const [nextCursor, setNextCursor] = useState(initialNextCursor);
  const [error, setError] = useState<string | null>(initialError);
  const [streaming, setStreaming] = useState(false);
  const [retrying, setRetrying] = useState(false);

  const [topicQuery, setTopicQuery] = useState("");
  const [anyTopic, setAnyTopic] = useState(false);
  const filterKey = `prism:event-filter:${contractId}`;

  // A filter in the URL (`topic`, `anyTopic`) wins so a copied link reproduces it.
  // Otherwise the filter is kept in sessionStorage so it survives moving between views.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.has("topic") || params.has("anyTopic")) {
      setTopicQuery(params.get("topic") ?? "");
      setAnyTopic(params.get("anyTopic") === "1");
      return;
    }
    let saved: { query?: unknown; anyTopic?: unknown } | null = null;
    try {
      saved = JSON.parse(window.sessionStorage.getItem(filterKey) ?? "null");
    } catch {
      // Storage disabled or corrupt; start unfiltered.
    }
    setTopicQuery(typeof saved?.query === "string" ? saved.query : "");
    setAnyTopic(saved?.anyTopic === true);
  }, [filterKey]);

  function updateFilter(query: string, matchAny: boolean) {
    setTopicQuery(query);
    setAnyTopic(matchAny);
    try {
      window.sessionStorage.setItem(filterKey, JSON.stringify({ query, anyTopic: matchAny }));
    } catch {
      // The filter still applies; it just won't persist.
    }
    // replaceState rather than a router navigation: the list is already on screen,
    // and re-rendering the page would just make the input flicker. Other params
    // (such as `network`) are kept so the copied link still names its network.
    const url = new URL(window.location.href);
    const trimmed = query.trim();
    if (trimmed) url.searchParams.set("topic", trimmed);
    else url.searchParams.delete("topic");
    if (matchAny) url.searchParams.set("anyTopic", "1");
    else url.searchParams.delete("anyTopic");
    window.history.replaceState(null, "", url);
  }

  const applyResult = useCallback((result: EventsResult) => {
    if ("error" in result) {
      setError(result.error);
      return;
    }
    setEvents(result.events);
    setNextCursor(result.nextCursor);
    setError(null);
  }, []);

  // Retries only this panel's fetch; the stream and the other panels are untouched.
  async function retry() {
    setRetrying(true);
    applyResult(await fetchEvents(contractId, limit));
    setRetrying(false);
  }

  const filtering = topicQuery.trim() !== "";
  const visibleEvents = filterEventsByTopic(events, topicQuery, anyTopic);

  // Events are streamed from the indexer, and polled whenever no stream is open.
  useEffect(() => {
<<<<<<< HEAD
    const id = setInterval(async () => {
      try {
        const res = await fetch(`/api/contract/${contractId}/events`);
        const data = await res.json();
        if (!res.ok || data.error) {
          setError(apiErrorMessage(data) ?? "The RPC node rejected the request.");
          return;
        }
=======
    let source: EventSource | undefined;
    let pollTimer: ReturnType<typeof setInterval> | undefined;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;

    function startPolling(everyMs: number) {
      if (pollTimer !== undefined) return;
      const timer = setInterval(async () => {
        // A response that lands after polling stopped could be older than the stream's data.
        const stale = () => pollTimer !== timer;
        const result = await fetchEvents(contractId, limit);
        if (stale()) return;
        applyResult(result);
      }, everyMs);
      pollTimer = timer;
    }

    function stopPolling() {
      clearInterval(pollTimer);
      pollTimer = undefined;
    }

    function connect() {
      const stream = new EventSource(`/api/contract/${contractId}/events/stream`);
      source = stream;
      stream.onopen = () => {
        stopPolling();
        setStreaming(true);
      };
      stream.addEventListener("events", (message) => {
        const data = JSON.parse((message as MessageEvent<string>).data);
>>>>>>> origin/main
        setEvents(data.events);
        setNextCursor(data.nextCursor ?? null);
        setError(null);
      });
      stream.onerror = () => {
        setStreaming(false);
        startPolling(STREAM_FALLBACK_POLL_MS);
        // The browser retries dropped connections itself, but not error responses.
        if (stream.readyState === EventSource.CLOSED) {
          retryTimer = setTimeout(connect, STREAM_RETRY_MS);
        }
      };
    }

    if (rpcFallback) startPolling(intervalMs);
    else if (typeof EventSource === "undefined") startPolling(STREAM_FALLBACK_POLL_MS);
    else connect();

    return () => {
      source?.close();
      clearTimeout(retryTimer);
      stopPolling();
      setStreaming(false);
    };
  }, [contractId, intervalMs, limit, rpcFallback, applyResult]);

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-x-3">
        <div className={stickyHeader ? "min-w-0 sticky top-0 z-10 bg-prism-bg" : "min-w-0"}>
          <SectionHeader
            title={title}
            count={events.length}
            cap={nextCursor !== null || rpcFallback ? limit : undefined}
            live
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <RefreshButton what="events" refreshing={refreshing} onRefresh={refresh} />
          {exportCsv && (
            <a
              href={`/api/contract/${encodeURIComponent(contractId)}/events?format=csv`}
              className="text-sm text-prism-accent hover:underline print:hidden"
            >
              Export CSV
            </a>
          )}
        </div>
      </div>
      <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
        <input
          type="search"
          value={topicQuery}
          onChange={(e) => updateFilter(e.target.value, anyTopic)}
          placeholder={anyTopic ? "Filter by any topic" : "Filter by topic[0]"}
          aria-label="Filter events by topic"
          className="flex-1 min-w-[160px] max-w-md bg-prism-bg border border-prism-border rounded-lg px-3 py-2 text-xs font-mono focus:border-prism-accent"
        />
        <label className="flex items-center gap-1.5 text-xs text-prism-muted">
          <input
            type="checkbox"
            checked={anyTopic}
            onChange={(e) => updateFilter(topicQuery, e.target.checked)}
          />
          Match any topic
        </label>
        <span className="text-xs text-prism-muted">{streaming ? "Live stream" : "Polling"}</span>
        {filtering && !error && (
          <span role="status" className="text-xs text-prism-muted">
            {visibleEvents.length} of {events.length} loaded events
          </span>
        )}
        {filtering && (
          <button
            type="button"
            onClick={() => updateFilter("", false)}
            className="text-xs text-prism-accent hover:underline print:hidden"
          >
            Clear filter
          </button>
        )}
      </div>
      {rpcFallback && (
        <p className="mb-3 text-xs text-prism-muted">
          No indexer is configured, so these events come from the RPC node. Events only reach back as far as the
          node&apos;s retention window (about 24h), and older events are not shown.
        </p>
      )}
      {filtering && (
        <p className="hidden print:block mb-3 text-xs text-prism-muted">
          Filtered by {anyTopic ? "any topic" : "topic[0]"} containing &quot;{topicQuery.trim()}&quot;:{" "}
          {visibleEvents.length} of {events.length} loaded events.
        </p>
      )}
      {filtering && !error && events.length > 0 && visibleEvents.length === 0 ? (
        <EmptyState>No loaded events match this topic filter.</EmptyState>
      ) : (
        <EventLog
          events={visibleEvents}
          specs={specs}
          error={error}
          onRetry={retry}
          retrying={retrying}
        />
      )}
    </>
  );
}
