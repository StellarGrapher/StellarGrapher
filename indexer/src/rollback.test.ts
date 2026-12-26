import { readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  MIGRATIONS_DIR,
  asSingleStatement,
  parseRollbackArgs,
  planRollback,
  readDownSql,
  type MigrationRecord,
} from "./rollback.js";

const applied = (name: string): MigrationRecord => ({
  migration_name: name,
  finished_at: new Date(0),
  rolled_back_at: null,
});

describe("parseRollbackArgs", () => {
  it("defaults to a dry run of the latest migration", () => {
    expect(parseRollbackArgs([])).toEqual({ confirm: false });
  });

  it("reads --to and --confirm", () => {
    expect(parseRollbackArgs(["--to", "1_init", "--confirm"])).toEqual({
      to: "1_init",
      confirm: true,
    });
  });

  it("rejects a --to without a name rather than treating the next flag as one", () => {
    expect(() => parseRollbackArgs(["--to", "--confirm"])).toThrow("--to needs a migration name");
    expect(() => parseRollbackArgs(["--to"])).toThrow("--to needs a migration name");
  });

  it("rejects unknown arguments", () => {
    expect(() => parseRollbackArgs(["--force"])).toThrow("Unknown argument: --force");
  });
});

describe("planRollback", () => {
  const records = [applied("1_init"), applied("2_gaps"), applied("3_tokens")];

  it("rolls back only the latest migration by default", () => {
    expect(planRollback(records)).toEqual(["3_tokens"]);
  });

  it("rolls back everything after --to, newest first", () => {
    expect(planRollback(records, "1_init")).toEqual(["3_tokens", "2_gaps"]);
  });

  it("has nothing to do on an empty history or when already at --to", () => {
    expect(planRollback([])).toEqual([]);
    expect(planRollback(records, "3_tokens")).toEqual([]);
  });

  it("ignores attempts already marked as rolled back", () => {
    const retried = { ...applied("4_retry"), finished_at: null, rolled_back_at: new Date(0) };
    expect(planRollback([...records, retried])).toEqual(["3_tokens"]);
  });

  it("refuses to run while a migration is in a failed state", () => {
    const failed = { ...applied("4_broken"), finished_at: null };
    expect(() => planRollback([...records, failed])).toThrow(
      "prisma migrate resolve --rolled-back 4_broken"
    );
  });

  it("rejects a --to that is not applied", () => {
    expect(() => planRollback(records, "9_unknown")).toThrow("9_unknown is not applied");
  });
});

describe("down.sql scripts", () => {
  const migrations = readdirSync(MIGRATIONS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name);

  it.each(migrations)("%s can be rolled back", async (name) => {
    const sql = await readDownSql(name);
    // Would end the DO block the script is wrapped in.
    expect(sql).not.toContain("$rollback$");
  });

  it("reports a migration without one", async () => {
    await expect(readDownSql("9_unknown")).rejects.toThrow("No down.sql for migration 9_unknown");
  });

  it("is wrapped into a single statement, even when it ends in a comment", () => {
    expect(asSingleStatement("DROP TABLE a;\n-- done")).toBe(
      "DO $rollback$\nBEGIN\nDROP TABLE a;\n-- done\nEND\n$rollback$"
    );
  });
});
