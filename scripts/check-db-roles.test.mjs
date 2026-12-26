// Run with: node --test scripts/
// Checks that the least-privilege role grants documented in indexer/README.md
// cover the schema and the frontend queries, and that the runtime roles stay
// free of DDL.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readme = readFileSync(resolve(root, "indexer/README.md"), "utf8");
const schema = readFileSync(resolve(root, "indexer/prisma/schema.prisma"), "utf8");
const frontendSql = readFileSync(resolve(root, "frontend/src/lib/indexed-db.ts"), "utf8");

// The SQL block inside the "## Database Roles" section.
function documentedGrants() {
  const section = readme.match(/^## Database Roles\n([\s\S]*?)^## /m);
  assert.ok(section, "indexer/README.md has a '## Database Roles' section");
  const block = section[1].match(/```sql\n([\s\S]*?)```/);
  assert.ok(block, "the Database Roles section has a ```sql block");
  const sql = block[1].replace(/--.*$/gm, "");
  // Map role -> [{ privileges: Set, table }] for every GRANT ... ON <table> TO <role>.
  const grants = new Map();
  for (const stmt of sql.split(";")) {
    const m = stmt.replace(/\s+/g, " ").trim().match(/^GRANT (.+?) ON (.+) TO (\w+)$/i);
    if (!m) continue;
    const privileges = new Set(m[1].split(",").map((p) => p.trim().toUpperCase()));
    const tables = [...m[2].matchAll(/"([^"]+)"/g)].map((t) => t[1]);
    for (const table of tables) {
      if (!grants.has(m[3])) grants.set(m[3], []);
      grants.get(m[3]).push({ privileges, table });
    }
  }
  return grants;
}

function privilegesFor(grants, role, table) {
  const out = new Set();
  for (const g of grants.get(role) ?? []) {
    if (g.table === table) for (const p of g.privileges) out.add(p);
  }
  return out;
}

const modelTables = [...schema.matchAll(/^model (\w+) \{/gm)].map((m) => m[1]);
const frontendTables = [...new Set([...frontendSql.matchAll(/FROM "(\w+)"/g)].map((m) => m[1]))];

test("the schema and frontend queries reference the tables the test expects", () => {
  assert.ok(modelTables.length >= 10, `found ${modelTables.length} models`);
  assert.ok(frontendTables.includes("Invocation"));
});

test("the indexer role can write every model table", () => {
  const grants = documentedGrants();
  for (const table of modelTables) {
    const privs = privilegesFor(grants, "prism_indexer", table);
    assert.ok(privs.has("SELECT") && privs.has("INSERT"), `prism_indexer lacks SELECT/INSERT on ${table}`);
  }
});

test("the frontend role can read every table its queries use", () => {
  const grants = documentedGrants();
  for (const table of frontendTables) {
    assert.ok(privilegesFor(grants, "prism_frontend", table).has("SELECT"), `prism_frontend lacks SELECT on ${table}`);
  }
});

test("the frontend role is read-only", () => {
  const grants = documentedGrants();
  for (const g of grants.get("prism_frontend") ?? []) {
    assert.deepEqual([...g.privileges], ["SELECT"], `prism_frontend has ${[...g.privileges]} on ${g.table}`);
  }
});

test("runtime roles are not granted DDL or ownership", () => {
  const grants = documentedGrants();
  const ddl = ["ALL", "ALL PRIVILEGES", "CREATE", "ALTER", "DROP", "TRUNCATE", "REFERENCES", "TRIGGER"];
  for (const role of ["prism_indexer", "prism_frontend"]) {
    for (const g of grants.get(role) ?? []) {
      for (const p of ddl) {
        assert.ok(!g.privileges.has(p), `${role} is granted ${p} on ${g.table}`);
      }
    }
  }
});

test("the indexer deletes only from tables it prunes or resets", () => {
  const grants = documentedGrants();
  const deletable = (grants.get("prism_indexer") ?? [])
    .filter((g) => g.privileges.has("DELETE"))
    .map((g) => g.table)
    .sort();
  assert.deepEqual(deletable, ["BackfillCursor", "ContractEventRecord", "Invocation", "InvocationStorageChange", "TokenEvent"]);
});
