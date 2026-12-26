import { afterEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";

const url = vi.hoisted(() => ({ search: "" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
  usePathname: () => "/explorer",
  useSearchParams: () => new URLSearchParams(url.search),
}));

import NetworkLink from "./NetworkLink";
import { NetworkSelector } from "./NetworkSelector";

afterEach(() => {
  url.search = "";
});

describe("NetworkSelector", () => {
  it("shows the network from the URL and says which data is on screen", () => {
    url.search = "network=futurenet";
    const html = renderToStaticMarkup(<NetworkSelector current="testnet" />);
    expect(html).toMatch(/<option[^>]*value="futurenet"[^>]*selected/);
    expect(html).toContain("Showing testnet data");
  });

  it("falls back to the deployment's network for an unknown value", () => {
    url.search = "network=bogus";
    const html = renderToStaticMarkup(<NetworkSelector current="testnet" />);
    expect(html).toMatch(/<option[^>]*value="testnet"[^>]*selected/);
    expect(html).not.toContain("Showing");
  });
});

describe("NetworkLink", () => {
  it("keeps the selected network", () => {
    url.search = "q=x&network=mainnet";
    expect(renderToStaticMarkup(<NetworkLink href="/stats">Stats</NetworkLink>)).toContain(
      'href="/stats?network=mainnet"'
    );
  });

  it("renders the plain href without a selection", () => {
    expect(renderToStaticMarkup(<NetworkLink href="/stats">Stats</NetworkLink>)).toContain(
      'href="/stats"'
    );
  });
});
