/**
 * Embedded PostgreSQL bootstrap for the sandbox preview.
 * Not part of the shipped app — the real deployment uses Supabase PostgreSQL.
 *
 *  - initdb into /home/z/my-project/.pg/data (first run)
 *  - start on port 5432, create user `kb_admin` + database `khati_bazar`
 *  - stays alive so Postgres keeps running (started via setsid nohup)
 */
const path = require("node:path");
const EmbeddedPostgres = require("embedded-postgres").default;

const DATA_DIR = path.join(__dirname, "data");
const PORT = 5432;
const USER = "kb_admin";
const PASSWORD = "kb_local_secret";
const DB = "khati_bazar";

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: DATA_DIR,
    user: USER,
    password: PASSWORD,
    port: PORT,
    persistent: true,
    onError: (msgOrError) => {
      const text = typeof msgOrError === "string" ? msgOrError : msgOrError?.message ?? "";
      // Postgres emits noisy log lines on stderr; only surface fatal ones.
      if (/fatal|error/i.test(String(text))) console.error("[embedded-pg]", text);
    },
  });

  const fs = require("node:fs");
  if (!fs.existsSync(path.join(DATA_DIR, "PG_VERSION"))) {
    console.log("[embedded-pg] initialising data dir...");
    await pg.initialise();
    console.log("[embedded-pg] initdb done");
  }

  console.log("[embedded-pg] starting server...");
  await pg.start();
  console.log(`[embedded-pg] listening on :${PORT}`);

  // Ensure app database exists (retry loop while server warms up)
  for (let attempt = 1; attempt <= 30; attempt++) {
    try {
      await pg.createDatabase(DB);
      console.log(`[embedded-pg] database ${DB} ready`);
      break;
    } catch (err) {
      if (attempt === 30) {
        console.error("[embedded-pg] database create failed:", err.message);
      } else {
        await new Promise((r) => setTimeout(r, 500));
      }
    }
  }

  console.log("[embedded-pg] keep-alive loop");
  setInterval(() => {}, 60_000);
}

main().catch((err) => {
  console.error("[embedded-pg] fatal:", err);
  process.exit(1);
});
