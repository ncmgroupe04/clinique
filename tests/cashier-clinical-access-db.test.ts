import { beforeAll, describe, expect, it } from "vitest";
import { asSuperuser, asUser, createDb, seed, type Db, type Fixture } from "./helpers/db";

let db: Db;
let f: Fixture;
let docteurA: string;

beforeAll(async () => {
  db = await createDb([
    "0004_docteur_role.sql",
    "0007_subscriptions.sql",
    "0021_audit_details.sql",
    "0081_exam_requests.sql",
    "0082_patient_carnets.sql",
    "0084_cashier_clinical_access.sql",
  ]);
  f = await seed(db);
  docteurA = "00000000-0000-4000-8000-00000000d2c1";
  await asSuperuser(db);
  await db.query("insert into auth.users (id, email) values ($1, $2)", [docteurA, `${docteurA}@t.sn`]);
  await db.query(
    "insert into public.profiles (id, structure_id, role) values ($1, $2, 'docteur')",
    [docteurA, f.structA],
  );

  await asUser(db, docteurA);
  await db.query("select public.create_exam_request($1, $2, $3::jsonb)", [
    "Aminata Diop",
    "34 ans",
    JSON.stringify([{ label: "NFS" }]),
  ]);
  await db.query("select public.create_patient_carnet($1, $2, $3, $4)", [
    "Aminata Diop",
    "Aminata",
    "Diop",
    "1992",
  ]);
});

describe("accès caissier aux données cliniques (0084)", () => {
  it("par défaut, le caissier ne lit ni examens ni carnets", async () => {
    await asUser(db, f.cashierA);
    expect((await db.query("select id from public.exam_requests")).rows).toHaveLength(0);
    expect((await db.query("select id from public.exam_request_items")).rows).toHaveLength(0);
    expect((await db.query("select id from public.patient_carnets")).rows).toHaveLength(0);
  });

  it("le soignant de la structure lit toujours", async () => {
    await asUser(db, docteurA);
    expect((await db.query("select id from public.exam_requests")).rows).toHaveLength(1);
    expect((await db.query("select id from public.patient_carnets")).rows).toHaveLength(1);
  });

  it("l'admin peut ouvrir la lecture au caissier, et la refermer", async () => {
    await asSuperuser(db);
    await db.query("update public.structures set cashier_clinical_access = true where id = $1", [f.structA]);

    await asUser(db, f.cashierA);
    expect((await db.query("select id from public.exam_requests")).rows).toHaveLength(1);
    expect((await db.query("select id from public.exam_request_items")).rows).toHaveLength(1);
    expect((await db.query("select id from public.patient_carnets")).rows).toHaveLength(1);

    // L'ouverture ne donne aucun droit d'écriture.
    await expect(
      db.query("insert into public.patient_carnets (structure_id, patient_name, created_by) values ($1, 'X', $2)", [
        f.structA,
        f.cashierA,
      ]),
    ).rejects.toThrow();

    await asSuperuser(db);
    await db.query("update public.structures set cashier_clinical_access = false where id = $1", [f.structA]);
    await asUser(db, f.cashierA);
    expect((await db.query("select id from public.patient_carnets")).rows).toHaveLength(0);
  });

  it("l'autorisation d'une structure n'ouvre pas celle d'une autre", async () => {
    await asSuperuser(db);
    await db.query("update public.structures set cashier_clinical_access = true where id = $1", [f.structA]);
    await asUser(db, f.cashierB);
    expect((await db.query("select id from public.exam_requests")).rows).toHaveLength(0);
    expect((await db.query("select id from public.patient_carnets")).rows).toHaveLength(0);
  });
});
