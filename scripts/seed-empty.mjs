import { spawn } from "node:child_process";
import postgres from "postgres";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.log("seed: nothing to do");
  process.exit(0);
}

function connectionString(raw) {
  if (/sslmode=/i.test(raw)) return raw;
  if (/localhost|127\.0\.0\.1/.test(raw)) return raw;
  return raw.includes("?") ? `${raw}&sslmode=require` : `${raw}?sslmode=require`;
}

const sql = postgres(connectionString(url), { max: 1, prepare: false });
let empty = false;
try {
  const rows = await sql`select count(*)::int as count from users`;
  empty = (rows[0]?.count ?? 0) === 0;
} finally {
  await sql.end({ timeout: 5 });
}

if (!empty) {
  console.log("seed: users already present");
  process.exit(0);
}

const child = spawn(process.execPath, ["./node_modules/tsx/dist/cli.mjs", "src/db/seed.ts"], {
  stdio: "inherit",
  env: process.env,
});
child.on("exit", (code) => process.exit(code ?? 1));
