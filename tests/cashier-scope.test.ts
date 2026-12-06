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
  // Add a care for this structure so invoices can be created
  await db.query(
    "insert into public.cares (id, structure_id, name, price) values ($1, $2, 'Consultation', 5000)",
    [f.serviceA?.id ?? f.serviceA, f.structA],
  );
});

it("caissier peut annuler son propre ticket", async () => {
  await asUser(db, cashierC);
  const t = await db.query<{ id: string }>("select * from public.create_ticket($1, 'Patient', 1, 0)", [f.serviceA]);
  const r = await db.query<{ status: string }>("select status from public.cancel_ticket($1, 'motif test')", [t.rows[0].id]);
  expect(r.rows[0]?.status).toBe("annule");
});

it("admin de structure peut annuler le ticket d'un caissier", async () => {
  await asUser(db, f.adminA);
  const t = await db.query<{ id: string }>("select * from public.create_ticket($1, 'Patient', 1, 0)", [f.serviceA]);
  const r = await db.query<{ status: string }>("select status from public.cancel_ticket($1, 'motif test')", [t.rows[0].id]);
  expect(r.rows[0]?.status).toBe("annule");
});

it("caissier ne peut pas annuler un ticket créé par un autre caissier de la même structure", async () => {
  // Create ticket via cashierA
  await asUser(db, f.cashierA);
  const tA = await db.query<{ id: string }>("select * from public.create_ticket($1, 'Patient', 1, 0)", [f.serviceA]);

  // Try to cancel with cashierC (same structure, different user)
  await asUser(db, cashierC);
  await expect(db.query("select public.cancel_ticket($1, 'motif test')", [tA.rows[0].id])).rejects.toThrow();
});

it("admin peut annuler la dépense d'un caissier", async () => {
  await asUser(db, f.cashierA);
  const ins = await db.query<{ id: string }>(
    `insert into public.depenses (structure_id, libelle, categorie, montant) values ($1, 'Loyer', 'Loyer', 5000) returning id`,
    [f.structA],
  );
  const depId = ins.rows[0].id;

  await asUser(db, f.adminA);
  await db.query(
    "update public.depenses set status = 'annule', cancel_reason = 'Erreur' where id = $1",
    [depId],
  );

  await asSuperuser(db);
  const r = await db.query<{ status: string }>("select status from public.depenses where id = $1", [depId]);
  expect(r.rows[0].status).toBe("annule");
});

it("caissier ne peut pas annuler la dépense d'un autre caissier", async () => {
  await asUser(db, f.cashierA);
  const ins = await db.query<{ id: string }>(
    `insert into public.depenses (structure_id, libelle, categorie, montant) values ($1, 'Fournitures', 'Fournitures', 1000) returning id`,
    [f.structA],
  );
  const depId = ins.rows[0].id;

  await asUser(db, cashierC);
  await db.query(
    "update public.depenses set status = 'annule', cancel_reason = 'Erreur' where id = $1",
    [depId],
  );

  await asSuperuser(db);
  const r = await db.query<{ status: string }>("select status from public.depenses where id = $1", [depId]);
  expect(r.rows[0].status).toBe("actif");
});
