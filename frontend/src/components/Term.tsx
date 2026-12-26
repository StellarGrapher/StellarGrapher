"use client";

import { useId, useState } from "react";
import { SOROBAN_TERMS, type SorobanTerm } from "@/lib/soroban-terms";

interface Props {
  term: SorobanTerm;
  /** The term as it reads in the surrounding sentence. */
  children: React.ReactNode;
}

/**
 * A Soroban term with a tooltip that defines it and links to the Stellar docs.
 * It opens on hover or keyboard focus, stays open while focus is on the docs
 * link, and closes on Escape.
 */
export default function Term({ term, children }: Props) {
  const id = useId();
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const open = (hovered || focused) && !dismissed;
  const { definition, docsUrl } = SOROBAN_TERMS[term];

  return (
    <span
      className="relative inline-block"
      onMouseEnter={() => {
        setHovered(true);
        setDismissed(false);
      }}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return;
        setFocused(false);
        setDismissed(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") setDismissed(true);
      }}
    >
      <button
        type="button"
        aria-describedby={id}
        onClick={() => setDismissed(false)}
        className="cursor-help underline decoration-dotted underline-offset-4"
      >
        {children}
      </button>
      {/* The padding bridges the gap, so the pointer can reach the docs link. */}
      <span className={`absolute left-0 top-full z-50 w-64 pt-1 ${open ? "block" : "hidden"}`}>
        <span className="block rounded-lg border border-prism-border bg-prism-surface p-3 text-left font-sans text-xs font-normal normal-case text-prism-text shadow-lg">
          <span id={id} role="tooltip" className="block">
            {definition}
          </span>
          <a
            href={docsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block text-prism-accent hover:underline"
          >
            Stellar docs &rarr;
          </a>
        </span>
      </span>
    </span>
  );
}
