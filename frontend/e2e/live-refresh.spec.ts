import { expect, test } from "@playwright/test";
import { StrKey } from "@stellar/stellar-sdk";

const contractId = StrKey.encodeContract(Buffer.alloc(32, 1));
const eventsApi = `**/api/contract/${contractId}/events?limit=*`;

test("Refresh loads new events without waiting for the next poll", async ({ page }) => {
  await page.route(eventsApi, (route) =>
    route.fulfill({
      json: {
        events: [
          {
            id: "0000000001000-0000000001",
            contractId,
            type: "contract",
            topic: ["manually_refreshed"],
            value: "1",
            txHash: "a".repeat(64),
            ledger: 1000,
            timestamp: new Date().toISOString(),
          },
        ],
        nextCursor: null,
      },
    })
  );
  await page.goto(`/contract/${contractId}`);
  await page.getByRole("button", { name: "Refresh events" }).click();
  await expect(page.getByText("manually_refreshed")).toBeVisible();
});

test("a failed refresh says so and can be retried", async ({ page }) => {
  await page.route(eventsApi, (route) =>
    route.fulfill({
      status: 429,
      json: { error: { code: "RATE_LIMITED", message: "Rate limit exceeded. Try again shortly." } },
    })
  );
  await page.goto(`/contract/${contractId}`);
  const refresh = page.getByRole("button", { name: "Refresh events" });
  await refresh.click();
  await expect(page.getByText("Rate limit exceeded. Try again shortly.")).toBeVisible();
  await expect(refresh).toHaveAttribute("aria-disabled", "false");
});
