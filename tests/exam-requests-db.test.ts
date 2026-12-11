import { beforeAll, describe, expect, it } from "vitest";
import { asAnon, asSuperuser, asUser, createDb, seed, type Db, type Fixture } from "./helpers/db";

let db: Db;
let f: Fixture;
let docteurA: string;
let docteurB: string;
let requestA: string;

const ITEMS = JSON.stringify([{ label: "NFS" }, { label: "Glycémie" }]);

beforeAll(async () => {
  db = await createDb([
    "0004_docteur_role.sql",
    "0007_subscriptions.sql",
    "0021_audit_details.sql",
    "0081_exam_requests.sql",
    "0085_exam_reference_numbering.sql",
  ]);
  f = await seed(db);
  docteurA = "00000000-0000-4000-8000-00000000d0c1";
  docteurB = "00000000-0000-4000-8000-00000000d0c2";
  await asSuperuser(db);
  for (const [id, structureId] of [
    [docteurA, f.structA],
    [docteurB, f.structB],
  ] as const) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@t.sn`]);
    await db.query("insert into public.profiles (id, structure_id, role) values ($1, $2, 'docteur')", [id, structureId]);
  }

  await asUser(db, docteurA);
  const r = await db.query<{ id: string }>(
    "select public.create_exam_request($1, $2, $3::jsonb) as id",
    ["Aminata Diop", "34 ans", ITEMS],
  );
  requestA = r.rows[0].id;
});

describe("module Examens (0081)", () => {
  it("le docteur crée une demande et la relit avec ses lignes", async () => {
    await asUser(db, docteurA);
    const requests = await db.query<{ id: string; patient_name: string }>("select id, patient_name from public.exam_requests");
    expect(requests.rows).toEqual([{ id: requestA, patient_name: "Aminata Diop" }]);
    const items = await db.query<{ label: string; sort_order: number }>(
      "select label, sort_order from public.exam_request_items where exam_request_id = $1 order by sort_order",
      [requestA],
    );
    expect(items.rows).toEqual([
      { label: "NFS", sort_order: 1 },
      { label: "Glycémie", sort_order: 2 },
    ]);
  });

  it("une autre structure ne voit rien", async () => {
    await asUser(db, docteurB);
    expect((await db.query("select id from public.exam_requests")).rows).toHaveLength(0);
    expect((await db.query("select id from public.exam_request_items")).rows).toHaveLength(0);
  });

  it("l'écriture directe est refusée : passage obligé par la RPC", async () => {
    await asUser(db, docteurA);
    await expect(
      db.query("insert into public.exam_requests (structure_id, patient_name, doctor_id) values ($1, 'X', $2)", [
        f.structA,
        docteurA,
      ]),
    ).rejects.toThrow();
    await expect(
      db.query("insert into public.exam_request_items (exam_request_id, label) values ($1, 'Pirate')", [requestA]),
    ).rejects.toThrow();
  });

  it("le caissier ne peut pas créer de demande", async () => {
    await asUser(db, f.cashierA);
    await expect(
      db.query("select public.create_exam_request('Patient', '20 ans', $1::jsonb)", [ITEMS]),
    ).rejects.toThrow();
  });

  it("anon n'a accès à rien", async () => {
    await asAnon(db);
    await expect(db.query("select * from public.exam_requests")).rejects.toThrow();
    await expect(
      db.query("select public.create_exam_request('Patient', '20 ans', $1::jsonb)", [ITEMS]),
    ).rejects.toThrow();
  });

  it("refuse une demande vide ou sans examen", async () => {
    await asUser(db, docteurA);
    await expect(db.query("select public.create_exam_request('', null, $1::jsonb)", [ITEMS])).rejects.toThrow();
    await expect(db.query("select public.create_exam_request('Patient', null, '[]'::jsonb)")).rejects.toThrow();
    await expect(
      db.query("select public.create_exam_request('Patient', null, $1::jsonb)", [JSON.stringify([{ label: "  " }])]),
    ).rejects.toThrow();
  });

  it("les lignes ne peuvent pas être supprimées", async () => {
    await asSuperuser(db);
    await expect(db.query("delete from public.exam_request_items where exam_request_id = $1", [requestA])).rejects.toThrow();
    await expect(db.query("delete from public.exam_requests where id = $1", [requestA])).rejects.toThrow();
  });

  it("attribue un numéro unique et croissant par jour", async () => {
    await asUser(db, docteurA);
    const year = new Date().getFullYear();
    const first = await db.query<{ reference: string }>(
      "select reference from public.exam_requests where id = $1",
      [requestA],
    );
    expect(first.rows[0].reference).toBe(`001/${year}`);

    const created = await db.query<{ id: string }>(
      "select public.create_exam_request('Autre patient', null, $1::jsonb) as id",
      [ITEMS],
    );
    const second = await db.query<{ reference: string }>(
      "select reference from public.exam_requests where id = $1",
      [created.rows[0].id],
    );
    expect(second.rows[0].reference).toBe(`002/${year}`);
  });
});
