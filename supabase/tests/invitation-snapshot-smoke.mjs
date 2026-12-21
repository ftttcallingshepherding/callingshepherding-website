import assert from 'node:assert/strict';
import fs from 'node:fs';
import process from 'node:process';
import console from 'node:console';
import { URL } from 'node:url';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

// In-memory only: no external database or credentials.
const require = createRequire(import.meta.url);
const { PGlite } = require(require.resolve('@electric-sql/pglite', {
  paths: [resolve(process.env.PGLITE_TEST_PREFIX || process.cwd())],
}));
const file = JSON.parse(fs.readFileSync(new URL('../baseline-candidates/schema-inventory.json', import.meta.url), 'utf8'));
const snapshot = file.application_objects;
const db = new PGlite();
const profile = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [student, manager, other, admin, person, unassigned] = [1,2,3,4,11,12].map(profile);
const tables = ['profiles', 'people', 'shepherding_assignments', 'event_invitations'];
const funcs = ['is_admin', 'is_shepherding_member', 'can_manage_shepherding', 'can_access_person',
  'set_event_invitation_actor','set_shepherding_record_editor','set_updated_at'];
await db.exec(`
create role authenticated;
create role anon;
create schema auth;
create schema private;
grant usage on schema auth to authenticated, anon;
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
set search_path to public;
`);
for (const t of tables) {
  const cols = snapshot.columns.filter(c => c.object_name === t);
  const def = cols.map(c => [c.column_name, c.data_type, c.nullable ? '' : 'not null',
    c.default_expr ? 'default ' + c.default_expr : ''].join(' '));
  await db.exec('create table public.' + t + ' (' + def.join(', ') + ')');
  for (const c of snapshot.constraints.filter(c => c.table_name === t && c.constraint_type === 'primary_key')) {
    await db.exec('alter table public.' + t + ' add constraint ' + c.constraint_name + ' ' + c.definition);
  }
}
for (const c of snapshot.constraints.filter(c => c.table_name === 'event_invitations' && c.constraint_type === 'foreign_key')) {
  await db.exec('alter table public.event_invitations add constraint ' + c.constraint_name + ' ' + c.definition);
}
for (const f of funcs) await db.exec(snapshot.functions.find(x => x.function_name === f).definition);
for (const t of snapshot.triggers.filter(t => t.table_name === 'event_invitations')) await db.exec(t.definition);
for (const g of file.permissions.function_execute_grants.filter(g => funcs.includes(g.function_name) && g.grantee === 'authenticated')) {
  await db.exec('grant execute on function ' + g.signature + ' to authenticated');
}
for (const g of file.permissions.table_and_sequence_grants.filter(g => g.object_name === 'event_invitations' && ['anon','authenticated'].includes(g.grantee) && ['SELECT','INSERT','UPDATE'].includes(g.privilege_type))) {
  await db.exec('grant ' + g.privilege_type + ' on public.event_invitations to ' + g.grantee);
}
await db.exec('alter table public.event_invitations enable row level security');
for (const p of snapshot.policies.filter(p => p.table_name === 'event_invitations')) {
  await db.exec(`create policy ${p.policyname} on public.event_invitations for ${p.command} to authenticated ` +
    (p.using_expression ? `using (${p.using_expression}) ` : '') +
    (p.with_check_expression ? `with check (${p.with_check_expression})` : ''));
}
await db.exec(`
insert into profiles (id, role) values ('${student}','general_member'), ('${other}','general_member'), ('${manager}','shepherding_member'), ('${admin}','admin');
insert into people (id, full_name) values ('${person}','Fixture A'), ('${unassigned}','Fixture B');
insert into shepherding_assignments (person_id, student_user_id) values ('${person}','${student}'), ('${person}','${other}');
`);
async function useRole(id, fn, role = 'authenticated') {
  await db.exec('begin; set local role ' + role);
  try {
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [id]);
    const result = await fn();
    await db.exec('commit');
    return result;
  } catch (e) {
    await db.exec('rollback');
    throw e;
  }
}
const insert = (id, name) => db.query('insert into event_invitations (person_id,event_type) values ($1,$2) returning *', [id, name]).then(r => r.rows[0]);
const edit = (id, status) => db.query('update event_invitations set invitation_status=$2 where id=$1 returning *', [id,status]).then(r => r.rows[0]);
const list = () => db.query('select id from event_invitations').then(r => r.rows);
const a = await useRole(student, () => insert(person,'Fixture invite'));
assert.equal(a.created_by, student);
assert.equal(a.updated_by, student);
assert.equal((await useRole(student, () => edit(a.id,'accepted'))).invitation_status, 'accepted');
assert.equal(await useRole(other, () => edit(a.id,'declined')), undefined);
await assert.rejects(useRole(student, () => insert(unassigned,'Unassigned fixture')), {code:'42501'});
const b = await useRole(manager, () => insert(unassigned,'Manager fixture'));
assert.equal(b.created_by, manager);
const c = await useRole(admin, () => edit(a.id,'confirmed'));
assert.equal(c.updated_by, admin);
assert.equal(c.created_by, student);
assert.ok(c.updated_at.getTime() >= a.updated_at.getTime());
assert.deepEqual(await useRole(student,list), [{id:a.id}]);
await assert.rejects(useRole('',list,'anon'), {code:'42501'});
console.log('PASS invitation snapshot: insert and return, author update, other-author denied, unassigned insert denied, manager insert, admin update with recorded actor, scoped read, anon denied');
await db.close();
