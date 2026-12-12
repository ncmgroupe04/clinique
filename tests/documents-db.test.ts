import { beforeAll, describe, expect, it } from "vitest";
import { asSuperuser, asUser, createDb, seed, type Db, type Fixture } from "./helpers/db";

let db: Db;
let f: Fixture;
let docteurA: string;
let patientA: string;
let patientB: string;

const GEN = "select public.create_document_generation($1, $2::uuid, $3::jsonb) as result";

beforeAll(async () => {
  db = await createDb([
    "0004_docteur_role.sql",
    "0007_subscriptions.sql",
    "0021_audit_details.sql",
    "0033_patients.sql",
    "0087_documents_module.sql",
    "0089_documents_security_hardening.sql",
    "0090_document_role_permissions.sql",
  ]);
  f = await seed(db);
  docteurA = "00000000-0000-4000-8000-00000000d0c1";
  patientA = "00000000-0000-4000-8000-00000000a1c1";
  patientB = "00000000-0000-4000-8000-00000000a1c2";

  await asSuperuser(db);
  await db.query("insert into auth.users (id, email) values ($1, $2)", [docteurA, `${docteurA}@t.sn`]);
  await db.query("insert into public.profiles (id, structure_id, role) values ($1, $2, 'docteur')", [
    docteurA,
    f.structA,
  ]);
  await db.query("insert into public.patients (id, structure_id, full_name, created_by) values ($1, $2, 'Moussa FALL', $3)", [
    patientA,
    f.structA,
    f.adminA,
  ]);
  await db.query("insert into public.patients (id, structure_id, full_name, created_by) values ($1, $2, 'Awa NDIAYE', $3)", [
    patientB,
    f.structB,
    f.adminB,
  ]);
});

describe("RPC de génération : matrice document / rôle", () => {
  it("refuse un document clinique au caissier", async () => {
    await asUser(db, f.cashierA);
    await expect(db.query(GEN, ["MED-02", patientA, "{}"])).rejects.toThrow(/Accès refusé/);
  });

  it("refuse un document de caisse au docteur", async () => {
    await asUser(db, docteurA);
    await expect(db.query(GEN, ["ADM-01", patientA, "{}"])).rejects.toThrow(/Accès refusé/);
  });

  it("autorise le docteur et numérote séquentiellement", async () => {
    await asUser(db, docteurA);
    const first = await db.query<{ result: { number: number } }>(GEN, ["MED-02", patientA, JSON.stringify({ motif: "fièvre" })]);
    expect(first.rows[0].result.number).toBe(1);
    const second = await db.query<{ result: { number: number } }>(GEN, ["MED-02", patientA, "{}"]);
    expect(second.rows[0].result.number).toBe(2);
  });

  it("refuse un code hors catalogue", async () => {
    await asUser(db, f.cashierA);
    await expect(db.query(GEN, ["ZZZ-99", patientA, "{}"])).rejects.toThrow(/Accès refusé/);
  });

  it("refuse un patient d'une autre structure", async () => {
    await asUser(db, f.cashierA);
    await expect(db.query(GEN, ["ADM-01", patientB, "{}"])).rejects.toThrow(/Patient introuvable/);
  });

  it("n'expose plus la numérotation directement", async () => {
    await asUser(db, f.cashierA);
    await expect(db.query("select public.next_document_number('ADM-01')")).rejects.toThrow(/permission denied/);
  });
});

describe("lecture RLS des données du module", () => {
  it("le caissier ne lit pas le journal des générations", async () => {
    await asUser(db, f.cashierA);
    const rows = await db.query("select id from public.document_generations");
    expect(rows.rows).toEqual([]);
  });

  it("l'admin d'une structure ne voit que ses mises en page", async () => {
    await asSuperuser(db);
    await db.query(
      "insert into public.document_template_overrides (structure_id, code, layout, updated_by) values ($1, 'MED-02', '{}', $2), ($3, 'MED-02', '{}', $4)",
      [f.structA, f.adminA, f.structB, f.adminB],
    );
    await asUser(db, f.adminA);
    const rows = await db.query<{ structure_id: string }>("select structure_id from public.document_template_overrides");
    expect(rows.rows).toEqual([{ structure_id: f.structA }]);
  });
});

describe("anonymisation RGPD des documents", () => {
  it("est réservée à l'éditeur", async () => {
    await asUser(db, f.cashierA);
    await expect(db.query("select public.anonymize_document_generations($1)", [f.structA])).rejects.toThrow(
      /Accès refusé/,
    );
  });

  it("efface le contenu et l'identité patient", async () => {
    await asUser(db, f.platform);
    const result = await db.query<{ anonymize_document_generations: number }>(
      "select public.anonymize_document_generations($1)",
      [f.structA],
    );
    expect(result.rows[0].anonymize_document_generations).toBeGreaterThan(0);

    await asSuperuser(db);
    const rows = await db.query<{ payload: unknown; patient_id: string | null }>(
      "select payload, patient_id from public.document_generations where structure_id = $1",
      [f.structA],
    );
    for (const row of rows.rows) {
      expect(row.payload).toEqual({});
      expect(row.patient_id).toBeNull();
    }
  });
});

describe("droits configurés par le propriétaire (0090)", () => {
  it("peut accorder un document clinique à la caisse", async () => {
    await asSuperuser(db);
    await db.query(
      "insert into public.document_role_permissions (structure_id, code, role, allowed) values ($1, 'MED-02', 'cashier', true)",
      [f.structA],
    );
    await asUser(db, f.cashierA);
    const result = await db.query<{ result: { number: number } }>(GEN, ["MED-02", patientA, "{}"]);
    expect(result.rows[0].result.number).toBeGreaterThan(0);
  });

  it("peut révoquer un document à la caisse", async () => {
    await asSuperuser(db);
    await db.query(
      "insert into public.document_role_permissions (structure_id, code, role, allowed) values ($1, 'ADM-01', 'cashier', false)",
      [f.structA],
    );
    await asUser(db, f.cashierA);
    await expect(db.query(GEN, ["ADM-01", patientA, "{}"])).rejects.toThrow(/Accès refusé/);
  });

  it("la personnalisation d'une structure ne s'applique pas aux autres", async () => {
    await asUser(db, f.cashierB);
    const result = await db.query<{ result: { number: number } }>(GEN, ["ADM-01", patientB, "{}"]);
    expect(result.rows[0].result.number).toBeGreaterThan(0);
  });
});

describe("rétention de 90 jours (0090)", () => {
  it("efface le contenu des documents plus anciens à la génération suivante", async () => {
    await asSuperuser(db);
    await db.query(
      "insert into public.document_generations (structure_id, code, year, number, patient_id, payload, created_by, created_at) values ($1, 'MED-03', 2026, 999, $2, $3::jsonb, $4, now() - interval '100 days')",
      [f.structA, patientA, JSON.stringify({ contenu: "très ancien" }), f.adminA],
    );

    await asUser(db, docteurA);
    await db.query(GEN, ["MED-02", patientA, "{}"]);

    await asSuperuser(db);
    const rows = await db.query<{ payload: unknown; patient_id: string | null }>(
      "select payload, patient_id from public.document_generations where code = 'MED-03' and number = 999",
    );
    expect(rows.rows[0].payload).toEqual({});
    expect(rows.rows[0].patient_id).toBeNull();
  });
});

describe("immuabilité du journal", () => {
  it("interdit la modification, sauf purge encadrée", async () => {
    await asSuperuser(db);
    await expect(db.query("update public.document_generations set payload = '{}'::jsonb")).rejects.toThrow(
      /Modification interdite/,
    );
    await db.query("select set_config('app.allow_document_update', 'on', false)");
    const updated = await db.query("update public.document_generations set payload = '{}'::jsonb returning id");
    expect(updated.rows.length).toBeGreaterThan(0);
    await db.query("select set_config('app.allow_document_update', '', false)");
  });
});
