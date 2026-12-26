import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MAX_HIDDEN_INTERVAL_MS, startLedgerPolling } from "./ledger-polling";

const INTERVAL = 6_000;

class FakeDocument extends EventTarget {
  hidden = false;

  setHidden(hidden: boolean) {
    this.hidden = hidden;
    this.dispatchEvent(new Event("visibilitychange"));
  }
}

let doc: FakeDocument;
let poll: ReturnType<typeof vi.fn<() => void>>;
let stop: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  doc = new FakeDocument();
  poll = vi.fn<() => void>();
  stop = startLedgerPolling(poll, INTERVAL, doc as unknown as Document);
});

afterEach(() => {
  stop();
  vi.useRealTimers();
});

describe("startLedgerPolling", () => {
  it("polls at a steady pace while visible", () => {
    vi.advanceTimersByTime(INTERVAL * 5);
    expect(poll).toHaveBeenCalledTimes(5);
  });

  it("doubles the delay after each poll while hidden", () => {
    doc.setHidden(true);
    // Polls at 6 s, 18 s and 42 s.
    vi.advanceTimersByTime(41_999);
    expect(poll).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    expect(poll).toHaveBeenCalledTimes(3);
  });

  it("never waits longer than the cap", () => {
    doc.setHidden(true);
    vi.advanceTimersByTime(60 * 60_000);
    poll.mockClear();
    vi.advanceTimersByTime(MAX_HIDDEN_INTERVAL_MS);
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("polls at once and resumes the normal pace when shown again", () => {
    doc.setHidden(true);
    vi.advanceTimersByTime(30_000);
    poll.mockClear();
    doc.setHidden(false);
    expect(poll).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(INTERVAL);
    expect(poll).toHaveBeenCalledTimes(2);
  });

  it("doesn't poll early when the tab was hidden only briefly", () => {
    vi.advanceTimersByTime(1_000);
    doc.setHidden(true);
    vi.advanceTimersByTime(1_000);
    doc.setHidden(false);
    expect(poll).not.toHaveBeenCalled();
    vi.advanceTimersByTime(4_000);
    expect(poll).toHaveBeenCalledTimes(1);
  });

  it("stops for good once stopped", () => {
    stop();
    doc.setHidden(true);
    doc.setHidden(false);
    vi.advanceTimersByTime(INTERVAL * 5);
    expect(poll).not.toHaveBeenCalled();
  });
});
