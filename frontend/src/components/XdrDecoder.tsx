"use client";

import { useRef, useState, useTransition } from "react";
import { decodeXdrAction } from "@/lib/actions";
import type { XdrDecodeResult } from "@/lib/xdr";
import CopyButton from "@/components/CopyButton";

type DecodeState = XdrDecodeResult | { error: string } | null;

/**
 * The decoded output as plain text, one `Label: value` per line, for pasting
 * into a ticket or a chat. Mirrors what's on screen, including the partial case.
 */
function toPlainText(result: XdrDecodeResult): string {
  const header = `Type: ${result.type}`;
  if (result.partial) {
    return `${header}\nPartially decoded: fields could not be read.`;
  }
  return [header, ...result.fields.map((field) => `${field.label}: ${field.value}`)].join("\n");
}

interface Props {
  /** Blob from the ?input= query param, so a decode can be linked to. */
  initialInput?: string;
  initialResult?: DecodeState;
}

/**
 * Blobs beyond this length aren't written to the URL. A transaction envelope
 * is usually a few hundred bytes, but there's no upper bound on XDR, and a URL
 * long enough to be rejected by a proxy is worse than no link at all.
 */
const MAX_LINKABLE_LENGTH = 3000;

export default function XdrDecoder({ initialInput = "", initialResult = null }: Props) {
  const [input, setInput] = useState(initialInput);
  const [result, setResult] = useState<DecodeState>(initialResult);
  const [pending, startTransition] = useTransition();
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /**
   * Keep the address bar in step with what's on screen, so a decode can be
   * shared or reloaded. replaceState rather than a router navigation: the
   * result is already rendered, and re-fetching the page to show what's
   * already there would just make the input flicker.
   */
  function syncUrl(value: string) {
    const url = new URL(window.location.href);
    if (value && value.length <= MAX_LINKABLE_LENGTH) {
      url.searchParams.set("input", value);
    } else {
      url.searchParams.delete("input");
    }
    window.history.replaceState(null, "", url);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      setResult(await decodeXdrAction(input));
      syncUrl(input.trim());
    });
  }

  function handleClear() {
    setInput("");
    setResult(null);
    syncUrl("");
  }

  return (
    <div>
      <form onSubmit={handleSubmit}>
        <textarea
          ref={textareaRef}
          value={input}
          onChange={(e) => setInput(e.target.value)}
          spellCheck={false}
          rows={6}
          placeholder="AAAAAgAAAAA…"
          className="w-full bg-prism-surface border border-prism-border rounded-xl px-3 py-3 text-xs font-mono outline-none focus:border-prism-accent resize-y break-all"
        />
        <div className="flex gap-2 mt-3">
          <button
            type="submit"
            disabled={pending}
            className="bg-prism-accent text-white px-4 py-2 rounded-lg text-xs font-medium hover:opacity-90 transition disabled:opacity-50"
          >
            {pending ? "Decoding…" : "Decode"}
          </button>
          <button
            type="button"
            onClick={handleClear}
            className="border border-prism-border px-4 py-2 rounded-lg text-xs font-medium text-prism-muted hover:text-prism-strong transition"
          >
            Clear
          </button>
        </div>
      </form>

      {result && (
        <div className="mt-5">
          {"error" in result ? (
            // Recoverable: the input is still in the textarea, so the reader can
            // fix it and resubmit. This button moves focus there from the result.
            <div role="alert" className="rounded-xl border border-prism-border bg-prism-surface p-5">
              <p className="text-prism-red text-sm break-words">{result.error}</p>
              <button
                type="button"
                onClick={() => {
                  textareaRef.current?.focus();
                  textareaRef.current?.select();
                }}
                className="mt-3 border border-prism-border px-4 py-2 rounded-lg text-xs font-medium text-prism-muted hover:text-prism-strong transition"
              >
                Edit input
              </button>
            </div>
          ) : (
            <div className="rounded-xl border border-prism-border bg-prism-surface p-5">
              <div className="flex flex-wrap items-center gap-3 mb-4">
                <span
                  className={`font-mono text-xs font-bold px-2 py-0.5 rounded ${
                    result.partial ? "bg-prism-red/20 text-prism-red" : "bg-prism-green/20 text-prism-green"
                  }`}
                >
                  {result.type}
                </span>
                <span className="text-xs text-prism-muted">detected type</span>
                <div className="ml-auto">
                  <CopyButton
                    value={toPlainText(result)}
                    what="decoded output"
                    text="Copy as text"
                  />
                </div>
              </div>
              {result.partial ? (
                <p className="text-xs text-prism-red">
                  Partially decoded: Prism recognized this as {result.type}, but couldn&apos;t read
                  its fields, so none are shown.
                </p>
              ) : (
                <dl className="space-y-3">
                  {result.fields.map((field) => (
                    <div key={field.label} className="grid grid-cols-1 sm:grid-cols-[10rem_1fr] gap-1 sm:gap-3 items-start">
                      <dt className="text-xs text-prism-muted">{field.label}</dt>
                      <dd className="text-xs font-mono break-all whitespace-pre-wrap">{field.value}</dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
