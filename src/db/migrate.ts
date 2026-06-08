import { join } from "node:path";
import { Pool } from "pg";
import { readFileSync } from "node:fs";
import { loadConfig } from "../config.js";

const here = __dirname;
const config = loadConfig();
const pg = new Pool({ connectionString: config.databaseUrl });

async function main(): Promise<void> {
  const sql = readFileSync(join(here, "schema.sql"), "utf8");
  await pg.query(sql);
  console.log("Schema applied.");
  await pg.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
