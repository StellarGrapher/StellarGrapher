/**
 * E2E tests for the network selector (issue #103).
 *
 * Verifies that:
 * - The NetworkSelector is visible in the Navbar on every page.
 * - Switching to futurenet appends `?network=futurenet` to the URL.
 * - Switching back to testnet updates the URL.
 * - The selection survives link, search and shortcut navigation (issue #194).
 */

import { expect, test } from "@playwright/test";

test.describe("NetworkSelector", () => {
  test("selector is visible in the Navbar on the explorer page", async ({ page }) => {
    await page.goto("/explorer");
    const selector = page.getByRole("combobox", { name: "Select Stellar network" });
    await expect(selector).toBeVisible();
  });

  test("switching to futurenet appends ?network=futurenet to the URL", async ({ page }) => {
    await page.goto("/explorer");
    const selector = page.getByRole("combobox", { name: "Select Stellar network" });
    await selector.selectOption("futurenet");
    await expect(page).toHaveURL(/network=futurenet/);
  });

  test("switching back to testnet from futurenet updates the URL", async ({ page }) => {
    await page.goto("/explorer?network=futurenet");
    const selector = page.getByRole("combobox", { name: "Select Stellar network" });
    await expect(selector).toHaveValue("futurenet");
    await selector.selectOption("testnet");
    await expect(page).toHaveURL(/network=testnet/);
  });

  test("the selection survives navigation between pages", async ({ page }) => {
    await page.goto("/xdr?network=futurenet");
    const selector = page.getByRole("combobox", { name: "Select Stellar network" });

    await page.getByRole("link", { name: "API", exact: true }).click();
    await expect(page).toHaveURL(/\/docs\?network=futurenet$/);
    await expect(selector).toHaveValue("futurenet");

    await page.getByRole("combobox", { name: "Search" }).fill("no such thing");
    await page.getByRole("button", { name: "Search" }).click();
    await expect(page).toHaveURL(/\/search\?q=no%20such%20thing&network=futurenet$/);

    await page.getByRole("heading", { name: "Search", exact: true }).click();
    await page.keyboard.press("g");
    await page.keyboard.press("x");
    await expect(page).toHaveURL(/\/xdr\?network=futurenet$/);
  });

  test("an unknown network is not carried along", async ({ page }) => {
    await page.goto("/xdr?network=bogus");
    await page.getByRole("link", { name: "API", exact: true }).click();
    await expect(page).toHaveURL(/\/docs$/);
  });

  test("selector is visible on the XDR page", async ({ page }) => {
    await page.goto("/xdr");
    const selector = page.getByRole("combobox", { name: "Select Stellar network" });
    await expect(selector).toBeVisible();
  });
});
