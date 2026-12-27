import postgres from "postgres";

const url = process.env.DATABASE_URL?.trim() ?? "";
if (url === "") {
  console.log("signin-users: nothing to do");
  process.exit(0);
}

const people = [
  { name: "טל", email: "playsmarttal@gmail.com", username: "playsmarttal" },
  { name: "בן", email: "bimberman@gmail.com", username: "bimberman" },
];

function connectionString(raw) {
  if (/sslmode=/i.test(raw)) return raw;
  if (/localhost|127\.0\.0\.1/.test(raw)) return raw;
  return raw.includes("?") ? `${raw}&sslmode=require` : `${raw}?sslmode=require`;
}

const sql = postgres(connectionString(url), { max: 1, prepare: false });

try {
  await sql`alter table users add column if not exists username text`;
  await sql`alter table users add column if not exists google_subject text`;
  const roles = await sql`select id from roles where name = 'admin' limit 1`;
  const adminId = roles[0]?.id;
  if (!adminId) {
    console.log("signin-users: admin role missing");
    process.exit(0);
  }
  for (const person of people) {
    const existing = await sql`select id, active from users where email = ${person.email} limit 1`;
    let userId = existing[0]?.id;
    if (!userId) {
      const inserted = await sql`
        insert into users (name, email, username, active)
        values (${person.name}, ${person.email}, ${person.username}, true)
        returning id
      `;
      userId = inserted[0].id;
      console.log(`signin-users: added ${person.email}`);
    } else if (!existing[0].active) {
      await sql`update users set active = true, updated_at = now() where id = ${userId}`;
      console.log(`signin-users: reactivated ${person.email}`);
    }
    await sql`
      insert into user_roles (user_id, role_id)
      select ${userId}, ${adminId}
      where not exists (
        select 1 from user_roles where user_id = ${userId} and role_id = ${adminId}
      )
    `;
  }
  const dana = await sql`select id from users where email = 'dana@playsmart.local' limit 1`;
  if (dana[0]?.id) {
    const replacement = await sql`select id from users where email = 'ofir@playsmart.local' limit 1`;
    const replacementId = replacement[0]?.id;
    if (replacementId) {
      await sql`update pick_tasks set picker_id = ${replacementId}, updated_at = now() where picker_id = ${dana[0].id}`;
      await sql`update pack_tasks set packer_id = ${replacementId}, updated_at = now() where packer_id = ${dana[0].id}`;
      await sql`alter table inventory_transactions disable trigger inventory_transactions_no_update`;
      try {
        await sql`update inventory_transactions set user_id = ${replacementId} where user_id = ${dana[0].id}`;
      } finally {
        await sql`alter table inventory_transactions enable trigger inventory_transactions_no_update`;
      }
      await sql`update scan_events set user_id = ${replacementId} where user_id = ${dana[0].id}`;
      await sql`update audit_events set user_id = ${replacementId} where user_id = ${dana[0].id}`;
      await sql`update order_status_history set user_id = ${replacementId} where user_id = ${dana[0].id}`;
    }
    await sql`delete from user_roles where user_id = ${dana[0].id}`;
    await sql`delete from users where id = ${dana[0].id}`;
    console.log("signin-users: removed dana@playsmart.local");
  }
} finally {
  await sql.end({ timeout: 5 });
}
