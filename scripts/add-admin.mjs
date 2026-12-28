/**
 * Give one named person the admin role. Run by hand, never from a build:
 *   npm run db:add-admin -- name@example.com "Full name"
 * A disabled user is refused. Re-activate people from the Users screen.
 */
import postgres from "postgres";

const [emailArg, nameArg] = process.argv.slice(2);
const email = emailArg?.trim().toLowerCase() ?? "";
const url = process.env.DATABASE_URL?.trim() ?? "";

if (!/^[^\s@]+@[^\s@]+$/.test(email)) {
  console.error('Usage: npm run db:add-admin -- name@example.com "Full name"');
  process.exit(1);
}
if (url === "") {
  console.error("DATABASE_URL is not set");
  process.exit(1);
}

function connectionString(raw) {
  if (/sslmode=/i.test(raw)) return raw;
  if (/localhost|127\.0\.0\.1/.test(raw)) return raw;
  return raw.includes("?") ? `${raw}&sslmode=require` : `${raw}?sslmode=require`;
}

const sql = postgres(connectionString(url), { max: 1, prepare: false });

try {
  await sql.begin(async (tx) => {
    const [role] = await tx`select id from roles where name = 'admin' limit 1`;
    if (!role) throw new Error("The admin role is missing. Seed or create the roles first.");

    let [person] = await tx`select id, active from users where lower(email) = ${email} limit 1`;
    if (person && !person.active) {
      throw new Error(`${email} is disabled. Re-activate them from the Users screen.`);
    }
    if (!person) {
      const name = nameArg?.trim() || email.split("@")[0];
      [person] = await tx`
        insert into users (name, email, username, active)
        values (${name}, ${email}, ${email.split("@")[0]}, true)
        returning id, active
      `;
    }
    await tx`
      insert into user_roles (user_id, role_id)
      select ${person.id}, ${role.id}
      where not exists (
        select 1 from user_roles where user_id = ${person.id} and role_id = ${role.id}
      )
    `;
    await tx`
      insert into audit_events (user_id, action, entity_type, entity_id, detail)
      values (null, 'admin_added_by_script', 'user', ${person.id}, ${email})
    `;
  });
  console.log(`${email} is an active admin`);
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await sql.end({ timeout: 5 });
}
