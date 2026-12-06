import { beforeAll, expect, it } from "vitest";
import { asSuperuser, asUser, createDb, seed, type Db, type Fixture } from "./helpers/db";

let db: Db;
let f: Fixture;
const cashierC = "00000000-0000-4000-8000-000000000098";

beforeAll(async () => {
  db = await createDb(["0010_factures.sql", "0020_private_rpc.sql", "0022_depenses.sql", "0061_cashier_scope.sql"]);
  f = await seed(db);
  await asSuperuser(db);
  await db.query("insert into auth.users (id, email) values ($1, $2)", [cashierC, "c@t.sn"]);
  await db.query("insert into public.profiles (id, structure_id, role) values ($1, $2, 'cashier')", [cashierC, f.structA]);
});

it("debug roles", async () => {
  await asUser(db, cashierC);
  const c = await db.query<any>("select app.user_role() as role, app.user_structure_id() as s, auth.uid() as uid");
  console.log("CASHIER C", c.rows[0], "structA", f.structA);

  await asUser(db, f.adminA);
  const a = await db.query<any>("select app.user_role() as role, app.user_structure_id() as s, auth.uid() as uid");
  console.log("ADMIN A", a.rows[0]);

  await asUser(db, cashierC);
  const t = await db.query<any>("select * from public.create_ticket($1, 'Patient', 1, 0)", [f.serviceA]);
  console.log("TICKET", t.rows[0]?.id, t.rows[0]?.created_by);

  await asUser(db, f.adminA);
  const r = await db.query<any>("select * from public.cancel_ticket($1, 'motif test')", [t.rows[0].id]);
  console.log("CANCELLED", r.rows[0]?.status);
  expect(r.rows[0]?.status).toBe("annule");
});
