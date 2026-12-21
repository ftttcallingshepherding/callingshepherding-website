import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import process from "node:process";
import console from "node:console";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { URL } from "node:url";

const require = createRequire(import.meta.url);
const load = (packageName, prefix) => require(require.resolve(packageName, {
  paths: [resolve(prefix || process.cwd())],
}));
const native = process.argv.includes("--native");
const baselineDir = process.env.SHEPHERDING_SCHEMA_REVIEW_DIR;
assert.ok(!baselineDir || native, "Schema review requires --native and a disposable local cluster.");
const testHandoff = process.argv.includes("--handoff");
const testStages = process.argv.includes("--stages");
let cluster;
let started = false;
let work;
const sessions = [];

async function nativeDatabase() {
  const EmbeddedPostgres = load("embedded-postgres", process.env.PG_NATIVE_TEST_PREFIX).default;
  work = mkdtempSync(resolve(tmpdir(), "fttt-pg-"));
  const logs = [];
  cluster = new EmbeddedPostgres({
    databaseDir: resolve(work, "db"),
    autoRehydrateSymlinks: true,
    port: 55437,
    password: randomBytes(24).toString("hex"),
    authMethod: "scram-sha-256",
    postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", "unix_socket_directories="],
    onLog: (message) => logs.push(message),
  });
  await cluster.initialise();
  try {
    await cluster.start();
    started = true;
  } catch {
    throw new Error("Isolated PostgreSQL could not start. " + logs.slice(-6).join(""));
  }
  return connect();
}

async function connect() {
  const client = cluster.getPgClient("postgres", "127.0.0.1");
  sessions.push(client);
  await client.connect();
  await client.query("SET statement_timeout = '10s'");
  return { exec: (sql) => client.query(sql), query: (sql, values) => client.query(sql, values) };
}
const candidate = (filename) => readFileSync(new URL(`../baseline-candidates/${filename}`, import.meta.url), "utf8");
const { application_objects: snapshot, permissions } = JSON.parse(candidate("schema-inventory.json"));
let db;
const uid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [manager, existingStudent, newStudent, person, region] = [1, 2, 3, 4, 5].map(uid);
const tables = ["profiles", "people", "people_private", "regions", "user_region_access", "shepherding_assignments"];
const policyTables = ["people", "people_private", "shepherding_assignments"];
if (testStages) {
  tables.push("person_stage_history");
  policyTables.push("person_stage_history");
}
const functions = ["is_admin", "is_shepherding_member", "can_manage_shepherding", "can_access_person",
  "set_updated_at", "enforce_assignment_region_authorization"];

try {
  db = native
    ? await nativeDatabase()
    : new (load("@electric-sql/pglite", process.env.PGLITE_TEST_PREFIX).PGlite)();
  await db.exec(`
    CREATE ROLE authenticated;
    CREATE ROLE anon;
    CREATE ROLE service_role;
    CREATE SCHEMA auth;
    GRANT USAGE ON SCHEMA auth TO authenticated;
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
  `);

  if (baselineDir) {
    // Minimal Auth interface for foreign keys and the app-owned profile trigger.
    // This intentionally does not emulate GoTrue or compare managed-role ACLs.
    await db.exec(`
      CREATE TABLE auth.users (
        id uuid PRIMARY KEY,
        raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb
      );
    `);
    await db.exec(readFileSync(resolve(baselineDir, "remote-schema.sql"), "utf8"));
    await db.exec("SET search_path TO public; SET row_security = on; SET statement_timeout = '10s'");
    await db.exec(readFileSync(resolve(baselineDir, "local-auth-bootstrap.sql"), "utf8"));
  } else {
    await db.exec("CREATE SCHEMA private; GRANT USAGE ON SCHEMA private TO authenticated");
    for (const table of tables) {
      const columns = snapshot.columns.filter((column) => column.object_name === table);
      const declarations = columns.map((column) => [
        column.column_name, column.data_type, column.nullable ? "" : "NOT NULL",
        column.default_expr ? "DEFAULT " + column.default_expr : "",
      ].join(" "));
      await db.exec(`CREATE TABLE public.${table} (${declarations.join(", ")})`);
    }

    for (const name of functions) {
      await db.exec(snapshot.functions.find((row) => row.function_name === name).definition);
    }

    for (const table of policyTables) {
      await db.exec(`ALTER TABLE public.${table} ENABLE ROW LEVEL SECURITY`);
      for (const row of permissions.table_and_sequence_grants.filter((grant) =>
        grant.object_name === table && grant.grantee === "authenticated" &&
        ["SELECT", "INSERT", "UPDATE"].includes(grant.privilege_type))) {
        await db.exec(`GRANT ${row.privilege_type} ON public.${table} TO authenticated`);
      }
      for (const row of snapshot.policies.filter((policy) => policy.table_name === table)) {
        await db.exec(`CREATE POLICY ${row.policyname} ON public.${table} FOR ${row.command} TO authenticated ` +
          (row.using_expression ? `USING (${row.using_expression}) ` : "") +
          (row.with_check_expression ? `WITH CHECK (${row.with_check_expression})` : ""));
      }
    }

    for (const row of snapshot.triggers.filter((trigger) => trigger.table_name === "shepherding_assignments")) {
      await db.exec(row.definition);
    }

  }

  async function createProfile(id, role = "general_member") {
    if (baselineDir) {
      await db.query("INSERT INTO auth.users (id, raw_user_meta_data) VALUES ($1, $2)",
        [id, { full_name: "Synthetic user" }]);
      const profile = (await db.query("SELECT role, display_name FROM public.profiles WHERE id = $1", [id])).rows[0];
      assert.deepEqual(profile, { role: "general_member", display_name: "Synthetic user" });
      if (role !== "general_member") await db.query("UPDATE public.profiles SET role = $2 WHERE id = $1", [id, role]);
      return;
    }
    await db.query("INSERT INTO public.profiles (id, role) VALUES ($1, $2)", [id, role]);
  }

  await db.exec(candidate("inactive-assignment-guard.sql"));
  await createProfile(manager, "admin");
  await createProfile(existingStudent);
  await createProfile(newStudent);
  await db.exec(`
    INSERT INTO public.regions (id, name) VALUES ('${region}', 'Synthetic region');
    INSERT INTO public.people (id, full_name, region_id) VALUES ('${person}', 'Synthetic person', '${region}');
    INSERT INTO public.people_private (person_id, general_notes) VALUES ('${person}', 'Synthetic note');
    INSERT INTO public.user_region_access (user_id, region_id) VALUES
      ('${existingStudent}', '${region}'), ('${newStudent}', '${region}');
  `);

  async function asUser(id, fn) {
    await db.exec("BEGIN; SET LOCAL ROLE authenticated");
    try {
      await db.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [id]);
      const result = await fn();
      await db.exec("COMMIT");
      return result;
    } catch (error) {
      await db.exec("ROLLBACK");
      throw error;
    }
  }

  const insert = (student) => asUser(manager, () => db.query(
    "INSERT INTO public.shepherding_assignments (person_id, student_user_id) VALUES ($1, $2) RETURNING id, is_active",
    [person, student],
  ).then((result) => result.rows[0]));
  const active = (state) => asUser(manager, () =>
    db.query("UPDATE public.people SET is_active = $1 WHERE id = $2 RETURNING is_active", [state, person]));
  const initial = await insert(existingStudent);
  assert.equal(initial.is_active, true);
  assert.equal((await active(false)).rows[0].is_active, false);
  await assert.rejects(insert(newStudent), { code: "P0001", message: "Assignment rejected: person is inactive." });

  const kept = await asUser(existingStudent, async () => {
    const result = await db.query("SELECT id, is_active FROM public.shepherding_assignments WHERE person_id = $1", [person]);
    const people = await db.query("SELECT id FROM public.people WHERE id = $1", [person]);
    const details = await db.query("SELECT person_id FROM public.people_private WHERE person_id = $1", [person]);
    return [result.rows, people.rows, details.rows];
  });
  assert.deepEqual(kept, [[initial], [{ id: person }], [{ person_id: person }]]);

  // The Codex baseline checks use another eligible student to verify that
  // belonging to a region does not by itself grant access to private rows.
  if (baselineDir) {
    const otherDetails = await asUser(newStudent, () => db.query(
      "SELECT person_id FROM public.people_private WHERE person_id = $1", [person],
    ));
    assert.deepEqual(otherDetails.rows, []);
    const studentCancel = await asUser(existingStudent, () => db.query(
      "UPDATE public.shepherding_assignments SET is_active = false WHERE id = $1 RETURNING id", [initial.id],
    ));
    assert.equal(studentCancel.rowCount, 0);

    const shepherd = uid(9);
    await createProfile(shepherd, "shepherding_member");
    await assert.rejects(asUser(shepherd, () => db.query(
      "INSERT INTO public.shepherding_assignments (person_id, student_user_id) VALUES ($1, $2)",
      [person, newStudent],
    )), { code: "P0001", message: "Assignment rejected: person is inactive." });
  }

  const cancelled = await asUser(manager, () => db.query(
    "UPDATE public.shepherding_assignments SET is_active = false WHERE id = $1 RETURNING is_active", [initial.id],
  ));
  assert.deepEqual(cancelled.rows, [{ is_active: false }]);
  assert.equal((await active(true)).rows[0].is_active, true);
  assert.equal((await insert(newStudent)).is_active, true);
  console.log("PASS inactive assignment candidate: blocked new insert, retained existing assignment and read access, allowed cancellation and new insert after reactivation");
  if (testHandoff) {
    await db.exec(candidate("assignment-handoff.sql"));
    const intended = uid(7);
    const outOfRegion = uid(8);
    await createProfile(intended);
    await createProfile(outOfRegion);
    await db.query("INSERT INTO user_region_access (user_id, region_id) VALUES ($1, $2)", [intended, region]);
    const source = await insert(existingStudent);
    const transfer = (by, next) => asUser(by, () =>
      db.query("SELECT public.handoff_shepherding_assignment($1, $2, $3) AS id",
        [person, source.id, next]).then((result) => result.rows[0].id));
    await assert.rejects(transfer(existingStudent, intended), { code: "42501" });
    await assert.rejects(transfer(manager, newStudent), {
      message: "Assignment handoff rejected: student is already assigned.",
    });
    await assert.rejects(transfer(manager, outOfRegion), {
      message: "Assignment rejected: member is not authorized for this region.",
    });
    const original = () => db.query(
      "SELECT is_active, ended_at FROM shepherding_assignments WHERE id = $1", [source.id]);
    assert.deepEqual((await original()).rows, [{ is_active: true, ended_at: null }]);

    const nextId = await transfer(manager, intended);
    const ended = (await original()).rows[0];
    assert.equal(ended.is_active, false);
    assert.ok(ended.ended_at);
    const added = await db.query(
      "SELECT person_id, student_user_id, assignment_type, assigned_by, is_active FROM shepherding_assignments WHERE id = $1",
      [nextId],
    );
    assert.deepEqual(added.rows, [{
      person_id: person, student_user_id: intended, assignment_type: "primary", assigned_by: manager, is_active: true,
    }]);
    await assert.rejects(transfer(manager, intended), {
      message: "Assignment handoff rejected: current assignment is not active.",
    });
    console.log("PASS assignment handoff candidate: role gate, duplicate rejection, rollback on insert failure, metadata, and repeat rejection");
  }

  if (testStages) {
    await db.exec(candidate("person-stage-change.sql"));
    const change = (who, stage, reason) => asUser(who, () =>
      db.query("SELECT public.change_person_stage($1, $2, $3) AS result", [person, stage, reason])
        .then((result) => result.rows[0].result));
    const list = () => db.query(
      "SELECT previous_stage, new_stage, change_reason, changed_by FROM person_stage_history WHERE person_id = $1 ORDER BY changed_at",
      [person],
    ).then((result) => result.rows);

    await assert.rejects(change(newStudent, "First stage", "Placed by member"), { code: "42501" });
    await assert.rejects(change(manager, "\t ", "Missing stage"), { code: "22023" });
    await assert.rejects(change(manager, "First stage", "\n "), { code: "22023" });
    await assert.rejects(asUser(manager, () => db.query(
      "UPDATE people SET current_stage = $2 WHERE id = $1", [person, "Unrecorded synthetic change"],
    )), { code: "42501" });
    const privilege = await db.query(
      "SELECT has_table_privilege('authenticated', 'public.person_stage_history', 'INSERT') AS can_insert",
    );
    assert.equal(privilege.rows[0].can_insert, false);
    const firstStage = await change(manager, "  First stage  ", "  Initial review  ");
    assert.equal(firstStage.changed, true);
    assert.ok(firstStage.history_id);
    assert.equal(firstStage.current_stage, "First stage");
    assert.equal((await change(manager, "First stage", "No duplicate")).changed, false);
    assert.deepEqual(await asUser(newStudent, list), [{
      previous_stage: null, new_stage: "First stage", change_reason: "Initial review", changed_by: manager,
    }]);

    // Fixture only: simulate a history write failure and check that the state update rolls back.
    await db.exec("ALTER TABLE person_stage_history ADD CONSTRAINT fixture_write_failure CHECK (change_reason <> 'Fixture rejection')");
    await assert.rejects(change(manager, "Second stage", "Fixture rejection"), { code: "23514" });
    const after = await db.query("SELECT current_stage FROM people WHERE id = $1", [person]);
    assert.equal(after.rows[0].current_stage, "First stage");
    assert.equal((await list()).length, 1);

    const next = await change(manager, "Second stage", "Follow-up");
    assert.equal(next.changed, true);
    assert.deepEqual((await list())[1], {
      previous_stage: "First stage", new_stage: "Second stage", change_reason: "Follow-up", changed_by: manager,
    });

    const regularUpdate = await asUser(manager, () => db.query(
      "UPDATE people SET full_name = $2 WHERE id = $1 RETURNING full_name", [person, "Synthetic change"],
    ));
    assert.equal(regularUpdate.rows[0].full_name, "Synthetic change");
    console.log("PASS stage candidate: role boundary, input validation, initial state, no-op, actor/history, and history failure rollback");
  }

  if (native) {
    const version = (await db.query("SHOW server_version")).rows[0].server_version;
    assert.match(version, /^17[.]12(?:[^0-9]|$)/);
    const first = await connect();
    const second = await connect();
    const beneficiary = uid(6);
    await createProfile(beneficiary);
    await db.query("INSERT INTO user_region_access (user_id, region_id) VALUES ($1, $2)", [beneficiary, region]);

    const pid = async (client) => (await client.query("SELECT pg_backend_pid() AS pid")).rows[0].pid;
    const firstPid = await pid(first);
    const secondPid = await pid(second);

    async function begin(client) {
      await client.exec("BEGIN; SET LOCAL ROLE authenticated");
      await client.query("SELECT set_config('request.jwt.claim.sub', $1, true)", [manager]);
    }

    async function expectBlocked(waiter, holder) {
      for (let attempt = 0; attempt < 100; attempt++) {
        const { rows } = await db.query("SELECT $2 = ANY(pg_blocking_pids($1)) AS waiting", [waiter, holder]);
        if (rows[0].waiting) return;
        await delay(20);
      }
      assert.fail("The waiter did not block on the expected PostgreSQL lock holder.");
    }

    const assign = (client) => client.query(
      "INSERT INTO shepherding_assignments (person_id, student_user_id) VALUES ($1, $2) RETURNING id",
      [person, beneficiary],
    );
    const deactivate = (client) => client.query("UPDATE people SET is_active = false WHERE id = $1", [person]);

    // If deactivation wins, the assignment waits, then checks the committed state.
    await begin(first);
    await deactivate(first);
    await begin(second);
    const delayedInsert = assign(second).then((value) => ({ value }), (error) => ({ error }));
    await expectBlocked(secondPid, firstPid);
    await first.exec("COMMIT");
    assert.equal((await delayedInsert).error?.message, "Assignment rejected: person is inactive.");
    await second.exec("ROLLBACK");

    // If assignment wins, deactivation waits and keeps the committed assignment.
    await active(true);
    await begin(first);
    const { rows } = await assign(first);
    await begin(second);
    const delayedDeactivation = deactivate(second).then((value) => ({ value }), (error) => ({ error }));
    await expectBlocked(secondPid, firstPid);
    await first.exec("COMMIT");
    assert.equal((await delayedDeactivation).value?.rowCount, 1);
    await second.exec("COMMIT");
    const result = await asUser(beneficiary, () =>
      db.query("SELECT id, is_active FROM shepherding_assignments WHERE id = $1", [rows[0].id]));
    assert.deepEqual(result.rows, [{ id: rows[0].id, is_active: true }]);
    if (baselineDir) console.log("PASS restored application schema and local Auth-to-profile trigger (synthetic Auth only)");
    console.log(`PASS PostgreSQL ${version}: both transaction orders serialize correctly`);
  }
} finally {
  if (native) {
    try {
      await Promise.allSettled(sessions.map((session) => session.end()));
      if (started) await cluster.stop();
    } finally {
      if (work) rmSync(work, { recursive: true, force: true });
    }
  } else if (db) {
    await db.close();
  }
}
