import { readFile } from "node:fs/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";
import { Prisma } from "@prisma/client";
import { prisma } from "./db.js";
import { log } from "./logger.js";

// Prisma can apply migrations but not undo them: `migrate resolve --rolled-back`
// only accepts failed ones. Each migration therefore ships a hand-written
// `down.sql` next to its `migration.sql`, and this command runs them.

const USAGE = "Usage: npm run prisma:rollback -- [--to <migration>] [--confirm]";

/** Resolves to the same directory from `src/` (tsx) and `dist/` (the Docker image). */
export const MIGRATIONS_DIR = fileURLToPath(new URL("../prisma/migrations", import.meta.url));

/** A row of Prisma's own `_prisma_migrations` table. */
export interface MigrationRecord {
  migration_name: string;
  finished_at: Date | null;
  rolled_back_at: Date | null;
}

export interface RollbackOptions {
  /** The migration to return to; it stays applied. Unset rolls back only the latest one. */
  to?: string;
  confirm: boolean;
}

export function parseRollbackArgs(args: string[]): RollbackOptions {
  const options: RollbackOptions = { confirm: false };
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === "--confirm") options.confirm = true;
    else if (args[i] === "--to") {
      const to = args[++i];
      if (!to || to.startsWith("--")) throw new Error(`--to needs a migration name. ${USAGE}`);
      options.to = to;
    } else throw new Error(`Unknown argument: ${args[i]}. ${USAGE}`);
  }
  return options;
}

/** The migrations to undo, newest first. `records` must be in the order they were applied. */
export function planRollback(records: MigrationRecord[], to?: string): string[] {
  const live = records.filter((record) => record.rolled_back_at === null);
  const failed = live.find((record) => record.finished_at === null);
  if (failed) {
    throw new Error(
      `Migration ${failed.migration_name} did not finish. Clear it first with: npx prisma migrate resolve --rolled-back ${failed.migration_name}`
    );
  }

  const applied = live.map((record) => record.migration_name);
  if (to === undefined) return applied.slice(-1);

  const index = applied.indexOf(to);
  if (index === -1) throw new Error(`Migration ${to} is not applied to this database`);
  return applied.slice(index + 1).reverse();
}

/** Read a migration's `down.sql`, failing if it is missing or empty. */
export async function readDownSql(name: string, dir: string = MIGRATIONS_DIR): Promise<string> {
  let sql: string;
  try {
    sql = await readFile(path.join(dir, name, "down.sql"), "utf8");
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    throw new Error(
      `No down.sql for migration ${name}. Run the rollback from the release that applied it, or restore a backup.`
    );
  }
  if (!sql.trim()) throw new Error(`down.sql for migration ${name} is empty`);
  return sql;
}

/**
 * Wrap a `down.sql` script in a DO block. Prisma sends raw SQL as a prepared
 * statement, which can only hold one command; a DO block counts as one.
 */
export function asSingleStatement(sql: string): string {
  return `DO $rollback$\nBEGIN\n${sql}\nEND\n$rollback$`;
}

export async function rollback(options: RollbackOptions): Promise<void> {
  const records = await prisma.$queryRaw<MigrationRecord[]>(
    Prisma.sql`SELECT "migration_name", "finished_at", "rolled_back_at"
                 FROM "_prisma_migrations"
                ORDER BY "started_at", "migration_name"`
  );
  const migrations = planRollback(records, options.to);
  if (migrations.length === 0) {
    log.info("nothing to roll back", { component: "rollback" });
    return;
  }

  // Read every script first, so a missing one stops the rollback before it starts.
  const scripts = await Promise.all(migrations.map((name) => readDownSql(name)));

  if (!options.confirm) {
    log.info("dry run; pass --confirm to roll back these migrations", {
      component: "rollback",
      migrations,
    });
    return;
  }

  // One transaction: either every migration is undone and forgotten, or none is.
  // Forgetting them lets `prisma migrate deploy` apply them again later.
  await prisma.$transaction(
    migrations.flatMap((name, i) => [
      // Safe to run unparameterized: the SQL is a file committed to this repo.
      prisma.$executeRawUnsafe(asSingleStatement(scripts[i])),
      prisma.$executeRaw(
        Prisma.sql`DELETE FROM "_prisma_migrations" WHERE "migration_name" = ${name}`
      ),
    ])
  );
  log.info("rolled back migrations", { component: "rollback", migrations });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await rollback(parseRollbackArgs(process.argv.slice(2)));
  } catch (err) {
    log.error("rollback failed", { component: "rollback", err });
    process.exitCode = 1;
  } finally {
    await prisma.$disconnect();
  }
}
