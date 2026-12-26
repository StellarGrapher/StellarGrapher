import { describe, expect, it } from "vitest";

import * as catchAll from "./route";

describe("unmatched /api/* routes", () => {
  it.each(["GET", "POST", "PUT", "PATCH", "DELETE"] as const)(
    "%s returns a structured 404 NOT_FOUND JSON body",
    async (method) => {
      const res = await catchAll[method]();

      expect(res.status).toBe(404);
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(await res.json()).toEqual({
        error: { code: "NOT_FOUND", message: "No such API endpoint" },
      });
    }
  );
});
