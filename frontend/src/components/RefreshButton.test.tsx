import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import RefreshButton from "./RefreshButton";

describe("RefreshButton", () => {
  it("names the panel it refreshes", () => {
    const html = renderToStaticMarkup(
      <RefreshButton what="events" refreshing={false} onRefresh={() => {}} />
    );
    expect(html).toContain('aria-label="Refresh events"');
    expect(html).toContain('aria-disabled="false"');
    expect(html).toContain(">Refresh<");
  });

  it("reports a refresh in progress without dropping keyboard focus", () => {
    const html = renderToStaticMarkup(
      <RefreshButton what="events" refreshing onRefresh={() => {}} />
    );
    expect(html).toContain('aria-disabled="true"');
    expect(html).not.toContain(" disabled");
    expect(html).toContain(">Refreshing…<");
  });
});
