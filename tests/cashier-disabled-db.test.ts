import { beforeAll, expect, it } from "vitest";
import { asSuperuser, asUser, createDb, seed, type Db, type Fixture } from "./helpers/db";

let db: Db;
let f: Fixture;

beforeAll(async () => {
  db = await createDb([
    "0030_appointments.sql",
    "0033_patients.sql",
    "0034_admin_modules.sql",
    "0062_cashier_disabled_modules.sql",
  ]);
  f = await seed(db);
});

it("un caissier n'a plus accès aux patients en base", async () => {
  await asSuperuser(db);
  await db.query("insert into public.patients (structure_id, full_name, created_by) values ($1, 'P', $2)", [f.structA, f.adminA]);

  await asUser(db, f.cashierA);
  expect((await db.query("select id from public.patients")).rows).toHaveLength(0);
  await expect(
    db.query("insert into public.patients (structure_id, full_name) values ($1, 'X')", [f.structA]),
  ).rejects.toThrow();
});

it("un caissier n'a plus accès à l'agenda en base", async () => {
  await asSuperuser(db);
  await db.query(
    "insert into public.appointments (structure_id, patient_name, appointment_date, appointment_time, created_by) values ($1, 'P', '2026-12-06', '10:00', $2)",
    [f.structA, f.adminA],
  );

  await asUser(db, f.cashierA);
  expect((await db.query("select id from public.appointments")).rows).toHaveLength(0);
  await expect(
    db.query(
      "insert into public.appointments (structure_id, patient_name, appointment_date, appointment_time) values ($1, 'X', '2026-12-06', '10:00')",
      [f.structA],
    ),
  ).rejects.toThrow();
});

it("un caissier n'a plus accès à l'assistance en base", async () => {
  await asUser(db, f.cashierA);
  expect((await db.query("select id from public.support_tickets")).rows).toHaveLength(0);
  await expect(
    db.query("insert into public.support_tickets (structure_id, subject, message) values ($1, 'Sujet', 'Message')", [f.structA]),
  ).rejects.toThrow();
});
