import { readdir, readFile } from "node:fs/promises";
import postgres from "postgres";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir("migrations").catch(() => []))
  .filter((file) => file.endsWith(".sql"))
  .sort();

if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}

function connectionString(raw) {
  if (/sslmode=/i.test(raw)) return raw;
  if (/localhost|127\.0\.0\.1/.test(raw)) return raw;
  return raw.includes("?") ? `${raw}&sslmode=require` : `${raw}?sslmode=require`;
}

const sql = postgres(connectionString(process.env.DATABASE_URL_UNPOOLED?.trim() || url), {
  max: 1,
  prepare: false,
});

try {
  await sql`set lock_timeout = '60s'`;
  await sql`select pg_advisory_lock(7272741)`;
  await sql`
    create table if not exists public.schema_migrations (
      name text primary key,
      applied_at timestamptz not null default now()
    )
  `;
  const done = new Set((await sql`select name from public.schema_migrations`).map((row) => row.name));
  // An existing database already has the PoC or CI schema. Replaying the dump
  // would fail because the enum types already exist, so record that migration
  // and let later files add the missing MVP columns and tables.
  const existing = await sql`
    select 1
    from information_schema.tables
    where table_schema = 'public' and table_name = 'users'
    limit 1
  `;
  if (existing.length > 0 && !done.has("001_schema.sql") && files.includes("001_schema.sql")) {
    await sql`insert into public.schema_migrations (name) values ('001_schema.sql')`;
    done.add("001_schema.sql");
    console.log("migrate: recorded 001_schema.sql");
  }
  for (const file of files.filter((name) => !done.has(name))) {
    const body = await readFile(`migrations/${file}`, "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(body);
      // The schema dump clears search_path for the session.
      await tx`select pg_catalog.set_config('search_path', 'public', false)`;
      await tx`insert into public.schema_migrations (name) values (${file})`;
    });
    console.log(`migrate: applied ${file}`);
  }
} finally {
  await sql.end({ timeout: 5 });
}
