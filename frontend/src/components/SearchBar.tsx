"use client";

import Link from "./NetworkLink";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import {
  exactSearchHit,
  groupSearchHits,
  resolveSearchRoute,
  type SearchCategory,
  type SearchHit,
} from "@/lib/search";
import { shortHash } from "@/lib/format";
import { useNetworkHref } from "@/hooks/useNetworkHref";

interface Props { initialValue?: string }

const SUGGEST_DELAY_MS = 250;

const CATEGORY_ICONS: Record<SearchCategory, string> = {
  contracts: "M9 4H7a2 2 0 0 0-2 2v4l-2 2 2 2v4a2 2 0 0 0 2 2h2m6-16h2a2 2 0 0 1 2 2v4l2 2-2 2v4a2 2 0 0 1-2 2h-2",
  transactions: "M4 8h14m-4-4 4 4-4 4m6 4H6m4-4-4 4 4 4",
  accounts: "M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21a8 8 0 0 1 16 0",
  ledgers: "m12 3 9 5-9 5-9-5 9-5zm-9 9 9 5 9-5M3 16l9 5 9-5",
};

export default function SearchBar({ initialValue = "" }: Props) {
  const [query, setQuery] = useState(initialValue);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  /** The last suggestions fetched, kept with their query so stale ones are never shown. */
  const [fetched, setFetched] = useState<{ query: string; hits: SearchHit[] } | null>(null);
  const router = useRouter();
  const networkHref = useNetworkHref();
  const inputRef = useRef<HTMLInputElement>(null);
  const listId = useId();

  const trimmed = query.trim();
  const exact = exactSearchHit(trimmed);
  // A complete identifier needs no lookup; anything else is searched for.
  const needsFetch = open && !exact && trimmed.length >= 2;
  const loading = needsFetch && fetched?.query !== trimmed;
  const hits = exact ? [exact] : fetched?.query === trimmed ? fetched.hits : [];
  const groups = groupSearchHits(hits);
  // The footer link is the last keyboard stop, after every hit.
  const options = [
    ...groups.flatMap((g) => g.hits.map((h) => h.href)),
    `/search?q=${encodeURIComponent(trimmed)}`,
  ];
  const expanded = open && trimmed.length > 0;
  const optionId = (index: number) => `${listId}-option-${index}`;

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key !== "/") return;
      const tag = (e.target as HTMLElement).tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      e.preventDefault();
      inputRef.current?.focus();
    }
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (!needsFetch) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`, {
          signal: controller.signal,
        });
        const data = res.ok ? await res.json() : null;
        setFetched({ query: trimmed, hits: data?.hits ?? [] });
      } catch {
        if (!controller.signal.aborted) setFetched({ query: trimmed, hits: [] });
      }
    }, SUGGEST_DELAY_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [needsFetch, trimmed]);

  function close() {
    setOpen(false);
    setActiveIndex(-1);
  }

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const route = resolveSearchRoute(query);
    if (!route) return;
    close();
    router.push(networkHref(route));
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      close();
    } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!trimmed) return;
      e.preventDefault();
      if (!open) {
        setOpen(true);
        return;
      }
      const step = e.key === "ArrowDown" ? 1 : -1;
      setActiveIndex((i) =>
        i < 0 && step < 0 ? options.length - 1 : (i + step + options.length) % options.length
      );
    } else if (e.key === "Enter" && expanded && options[activeIndex]) {
      e.preventDefault();
      close();
      router.push(networkHref(options[activeIndex]));
    }
  }

  function optionProps(index: number) {
    return {
      id: optionId(index),
      role: "option",
      "aria-selected": index === activeIndex,
      tabIndex: -1,
      href: options[index],
      onClick: close,
      onMouseEnter: () => setActiveIndex(index),
    };
  }

  let optionIndex = 0;

  return (
    <form onSubmit={handleSearch} className="flex gap-2">
      <div className="relative flex-1 min-w-0">
        <input
          ref={inputRef}
          type="text"
          role="combobox"
          aria-label="Search"
          aria-expanded={expanded}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={expanded && activeIndex >= 0 ? optionId(activeIndex) : undefined}
          autoComplete="off"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
            setActiveIndex(-1);
          }}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onBlur={close}
          onKeyDown={handleKeyDown}
          placeholder="Search tx, contract, account, ledger — press / to focus"
          className="w-full bg-prism-bg border border-prism-border rounded-lg px-4 py-2 text-sm outline-none focus:border-prism-accent font-mono placeholder:font-sans placeholder:text-prism-muted"
        />
        {expanded && (
          <div
            id={listId}
            role="listbox"
            aria-label="Search results"
            // Keeps focus on the input, so clicking a result doesn't close the list first.
            onMouseDown={(e) => e.preventDefault()}
            className="absolute left-0 right-0 top-full z-50 mt-2 max-h-96 overflow-y-auto rounded-lg border border-prism-border bg-prism-surface p-2 text-left shadow-lg"
          >
            {groups.map((group) => (
              <div key={group.key} role="group" aria-label={group.label}>
                <p aria-hidden="true" className="px-2 py-1 text-xs font-semibold uppercase text-prism-muted">
                  {group.label}
                </p>
                {group.hits.map((hit) => {
                  const index = optionIndex++;
                  return (
                    <Link
                      key={hit.href}
                      {...optionProps(index)}
                      title={hit.id}
                      className={`flex items-center gap-2 rounded px-2 py-1.5 text-xs text-prism-text ${
                        index === activeIndex ? "bg-prism-accent/20" : ""
                      }`}
                    >
                      <svg
                        aria-hidden="true"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="1.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="h-4 w-4 shrink-0 text-prism-accent"
                      >
                        <path d={CATEGORY_ICONS[hit.category]} />
                      </svg>
                      <span className="truncate font-mono">{shortHash(hit.id, 8)}</span>
                    </Link>
                  );
                })}
              </div>
            ))}
            {groups.length === 0 && (
              <p role="status" className="px-2 py-2 text-xs text-prism-muted">
                {loading ? "Searching…" : "No quick matches."}
              </p>
            )}
            <Link
              {...optionProps(options.length - 1)}
              className={`mt-1 block rounded border-t border-prism-border px-2 py-2 text-xs font-medium text-prism-accent ${
                activeIndex === options.length - 1 ? "bg-prism-accent/20" : ""
              }`}
            >
              See all results &rarr;
            </Link>
          </div>
        )}
      </div>
      <button
        type="submit"
        className="bg-prism-accent text-white px-4 py-2 rounded-lg text-sm font-medium hover:opacity-90 transition"
      >
        Search
      </button>
    </form>
  );
}
