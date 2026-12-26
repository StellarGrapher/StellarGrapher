/**
 * E2E tests for the print snapshot metadata on the contract page (issue #325).
 *
 * Verifies that:
 * - The "Network · Snapshot printed" line is hidden on screen and shown in print.
 * - The print button is hidden in print.
 * - Starting a print (beforeprint) refreshes the snapshot time, including for
 *   prints started from the browser menu, which only fire the event.
 */

import { expect, test } from "@playwright/test";
import { StrKey, hash } from "@stellar/stellar-sdk";

// Matches the showcase contract served by e2e/mock-rpc-server.cjs, so the
// page renders its full overview instead of the "Couldn't load" state.
const SHOWCASE_CONTRACT_ID = StrKey.encodeContract(hash(Buffer.alloc(32, 7)));
const SNAPSHOT_LINE = /Network: testnet · Snapshot printed .+ UTC/;

test.describe("print snapshot metadata", () => {
  test("print-only line shows network and snapshot time, and the button is hidden", async ({ page }) => {
    await page.goto(`/contract/${SHOWCASE_CONTRACT_ID}`);
    await expect(page.getByRole("heading", { name: "Contract", exact: true })).toBeVisible();

    const metadata = page.getByText(SNAPSHOT_LINE);
    await expect(metadata).toBeHidden();

    await page.emulateMedia({ media: "print" });
    await expect(metadata).toBeVisible();
    await expect(page.getByRole("button", { name: "Print / Save as PDF" })).toBeHidden();
  });

  test("beforeprint refreshes the snapshot time", async ({ page }) => {
    // Fixed clock keeps timers running but makes Date.now() deterministic.
    await page.clock.setFixedTime(new Date("2026-01-01T12:00:00Z"));
    await page.goto(`/contract/${SHOWCASE_CONTRACT_ID}`);
    await expect(page.getByRole("heading", { name: "Contract", exact: true })).toBeVisible();
    await page.emulateMedia({ media: "print" });

    const metadata = page.getByText(SNAPSHOT_LINE);
    await expect(metadata).toContainText("12:00");

    await page.clock.setFixedTime(new Date("2026-01-01T12:05:00Z"));
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await expect(metadata).toContainText("12:05");
    await expect(metadata).not.toContainText("12:00");
  });
});
