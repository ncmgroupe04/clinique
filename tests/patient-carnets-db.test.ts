import { beforeAll, describe, expect, it } from "vitest";
import { asAnon, asSuperuser, asUser, createDb, seed, type Db, type Fixture } from "./helpers/db";

let db: Db;
let f: Fixture;
let docteurA: string;
let docteurB: string;
let carnetA: string;

const SAVE = `select public.create_patient_carnet(
  $1, $2, $3, $4, $5, $6, $7, $8::date
) as carnet`;

beforeAll(async () => {
  db = await createDb([
    "0004_docteur_role.sql",
    "0007_subscriptions.sql",
    "0021_audit_details.sql",
    "0082_patient_carnets.sql",
  ]);
  f = await seed(db);
  docteurA = "00000000-0000-4000-8000-00000000d1c1";
  docteurB = "00000000-0000-4000-8000-00000000d1c2";
  await asSuperuser(db);
  for (const [id, structureId] of [
    [docteurA, f.structA],
    [docteurB, f.structB],
  ] as const) {
    await db.query("insert into auth.users (id, email) values ($1, $2)", [id, `${id}@t.sn`]);
    await db.query("insert into public.profiles (id, structure_id, role) values ($1, $2, 'docteur')", [id, structureId]);
  }

  await asUser(db, docteurA);
  const result = await db.query<{ carnet: { id: string } }>(SAVE, [
    "Aminata Diop",
    "Aminata",
    "Diop",
    "1992",
    "Moussa Diop",
    "pere",
    "Touba, Quartier Darou Khoudoss",
    "2026-01-05",
  ]);
  carnetA = result.rows[0].carnet.id;
});

describe("carnets patients versionnés (0082)", () => {
  it("le docteur enregistre une version et la relit", async () => {
    await asUser(db, docteurA);
    const rows = await db.query<{
      patient_name: string;
      prenoms: string;
      nom: string;
      birth_year: string | null;
      guardian: string;
      relation: string;
      address: string;
      first_visit: string;
    }>("select patient_name, prenoms, nom, birth_year, guardian, relation, address, first_visit::text as first_visit from public.patient_carnets");
    expect(rows.rows).toEqual([
      {
        patient_name: "Aminata Diop",
        prenoms: "Aminata",
        nom: "Diop",
        birth_year: "1992",
        guardian: "Moussa Diop",
        relation: "pere",
        address: "Touba, Quartier Darou Khoudoss",
        first_visit: "2026-01-05",
      },
    ]);
  });

  it("conserve l'historique : deux impressions, deux versions", async () => {
    await asUser(db, docteurA);
    await db.query(SAVE, [
      "Aminata Diop",
      "Aminata",
      "Diop",
      "1992",
      "Moussa Diop",
      "pere",
      "Dakar",
      "2026-01-05",
    ]);
    const rows = await db.query<{ count: number; latest: string }>(
      `select count(*)::int as count,
              (select address from public.patient_carnets order by created_at desc, id desc limit 1) as latest
       from public.patient_carnets`,
    );
    expect(rows.rows[0].count).toBe(2);
    expect(rows.rows[0].latest).toBe("Dakar");
  });

  it("une autre structure ne voit rien", async () => {
    await asUser(db, docteurB);
    expect((await db.query("select id from public.patient_carnets")).rows).toHaveLength(0);
  });

  it("l'écriture directe est refusée : passage obligé par la RPC", async () => {
    await asUser(db, docteurA);
    await expect(
      db.query(
        "insert into public.patient_carnets (structure_id, patient_name, created_by) values ($1, 'X', $2)",
        [f.structA, docteurA],
      ),
    ).rejects.toThrow();
  });

  it("le caissier ne peut pas enregistrer de carnet", async () => {
    await asUser(db, f.cashierA);
    await expect(
      db.query(SAVE, ["Patient", "P", "N", null, null, null, null, null]),
    ).rejects.toThrow();
  });

  it("anon n'a accès à rien", async () => {
    await asAnon(db);
    await expect(db.query("select * from public.patient_carnets")).rejects.toThrow();
    await expect(
      db.query(SAVE, ["Patient", "P", "N", null, null, null, null, null]),
    ).rejects.toThrow();
  });

  it("refuse un nom vide, un lien inconnu ou une année invalide", async () => {
    await asUser(db, docteurA);
    await expect(db.query(SAVE, ["  ", "P", "N", null, null, null, null, null])).rejects.toThrow();
    await expect(db.query(SAVE, ["Patient", "P", "N", null, null, "oncle", null, null])).rejects.toThrow();
    await expect(db.query(SAVE, ["Patient", "P", "N", "1899", null, null, null, null])).rejects.toThrow();
    await expect(db.query(SAVE, ["Patient", "P", "N", "92", null, null, null, null])).rejects.toThrow();
  });

  it("les versions ne peuvent pas être supprimées", async () => {
    await asSuperuser(db);
    await expect(db.query("delete from public.patient_carnets where id = $1", [carnetA])).rejects.toThrow();
  });
});
