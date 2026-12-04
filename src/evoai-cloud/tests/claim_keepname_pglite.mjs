// Proves migration_024_claim_keeps_collection_name.sql on an in-memory database.
// Does not connect to the live Supabase project. Run: tests/claim_keepname_run.sh
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const pkg = process.env.PGLITE_PKG || path.join(here, '.pglite', 'node_modules', '@electric-sql', 'pglite');
const { PGlite } = await import(pathToFileURL(path.join(pkg, 'dist', 'index.js')).href);

const mig = fs.readFileSync(path.join(root, 'migration_024_claim_keeps_collection_name.sql'), 'utf8');
const rollback = fs.readFileSync(path.join(root, 'rollback_024_claim_keeps_collection_name.sql'), 'utf8');

const OLD = `
create or replace function private.claim_managed(p_managed uuid, p_uid uuid) returns jsonb
language plpgsql security definer set search_path = '' as $fn$
declare
  m public.profiles%rowtype;
  u public.profiles%rowtype;
  n_veh int;
begin
  select * into m from public.profiles where id = p_managed for update;
  if not found or not m.managed or m.claimed_by is not null then
    raise exception 'managed client not claimable' using errcode = 'P0001';
  end if;
  select * into u from public.profiles where id = p_uid for update;
  if not found or u.managed or u.role <> 'owner' then raise exception 'role_not_eligible' using errcode = '42501'; end if;
  if m.managed_by = p_uid then raise exception 'cannot_claim_own_client' using errcode = '42501'; end if;
  if exists (select 1 from public.vehicles a join public.vehicles b on a.vin = b.vin and a.vin is not null
              where a.owner_id = p_managed and b.owner_id = p_uid) then
    raise exception 'vin_conflict' using errcode = 'P0001';
  end if;
  perform set_config('evoai.claiming', '1', true);
  update public.tech_access t set status = 'revoked', revoked_at = now(), revoked_by = p_uid
   where t.owner_id = p_managed and t.status in ('pending','active')
     and exists (select 1 from public.tech_access x
                  where x.owner_id = p_uid and x.tech_id = t.tech_id and x.status in ('pending','active')
                    and x.vehicle_id is not distinct from t.vehicle_id);
  update public.vehicles           set owner_id = p_uid where owner_id = p_managed;
  get diagnostics n_veh = row_count;
  update public.vehicle_financials set owner_id = p_uid where owner_id = p_managed;
  update public.expenses           set owner_id = p_uid where owner_id = p_managed;
  update public.reminders          set owner_id = p_uid where owner_id = p_managed;
  update public.advisories         set owner_id = p_uid where owner_id = p_managed;
  update public.tech_permissions   set owner_id = p_uid where owner_id = p_managed;
  update public.tech_access        set owner_id = p_uid, client_origin = true where owner_id = p_managed;
  update public.invites            set owner_id = p_uid where owner_id = p_managed and redeemed_at is null and revoked_at is null;
  update public.profiles set claimed_by = p_uid, claimed_at = now() where id = p_managed;
  update public.profiles set phone = coalesce(phone, m.phone) where id = p_uid;
  insert into public.audit_log (actor_id, action, entity_table, entity_id, owner_id, details)
  values (p_uid, 'managed_client_claimed', 'profiles', p_managed, p_uid, jsonb_build_object('vehicles', n_veh, 'managed_by', m.managed_by));
  return jsonb_build_object('managed_id', p_managed, 'owner_id', p_uid, 'vehicles', n_veh, 'tech_id', m.managed_by);
end $fn$;
`;

const db = new PGlite();
await db.exec(`
create schema if not exists private;
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon nologin; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated nologin; end if;
end $$;
create table public.profiles (
  id uuid primary key,
  role text not null default 'owner',
  display_name text,
  email text,
  phone text,
  managed boolean not null default false,
  managed_by uuid,
  claimed_by uuid,
  claimed_at timestamptz,
  collection_name text,
  constraint profiles_collection_name_chk check (
    collection_name is null or (collection_name = btrim(collection_name) and char_length(collection_name) between 1 and 60)
  )
);
create table public.vehicles (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  vin text,
  year int,
  make text,
  model text
);
create table public.vehicle_financials (id uuid primary key default gen_random_uuid(), owner_id uuid);
create table public.expenses (id uuid primary key default gen_random_uuid(), owner_id uuid);
create table public.reminders (id uuid primary key default gen_random_uuid(), owner_id uuid);
create table public.advisories (id uuid primary key default gen_random_uuid(), owner_id uuid);
create table public.tech_permissions (id uuid primary key default gen_random_uuid(), owner_id uuid);
create table public.tech_access (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  tech_id uuid,
  status text,
  vehicle_id uuid,
  revoked_at timestamptz,
  revoked_by uuid,
  client_origin boolean
);
create table public.invites (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid,
  redeemed_at timestamptz,
  revoked_at timestamptz
);
create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text,
  entity_table text,
  entity_id uuid,
  owner_id uuid,
  details jsonb
);
`);
await db.exec(OLD);

const q = async (s, params) => (await db.query(s, params)).rows;
const res = [];
const ok = (n, c, d) => { res.push({ n, pass: !!c, d }); console.log(c ? 'PASS' : 'FAIL', n, d ?? ''); };
const A = crypto.randomUUID();
await db.query(`insert into public.profiles(id, role, display_name) values($1,'admin','Admin')`, [A]);

async function newOwner(email, display) {
  const id = crypto.randomUUID();
  await db.query(`insert into public.profiles(id, role, display_name, email, managed) values($1,'owner',$2,$3,false)`, [id, display, email]);
  return id;
}
async function mkManaged(name, coll) {
  const id = crypto.randomUUID();
  await db.query(
    `insert into public.profiles(id, role, display_name, managed, managed_by, collection_name) values($1,'owner',$2,true,$3,$4)`,
    [id, name, A, coll]
  );
  await db.query(`insert into public.vehicles(owner_id, year, make, model) values($1,1999,'Test','Car')`, [id]);
  return id;
}
const getName = async (id) => (await q(`select collection_name from public.profiles where id=$1`, [id]))[0].collection_name;

let m = await mkManaged("Amy & David's collective", null);
let u = await newOwner('pre@x.test', 'Claimer Pre');
await db.query(`select private.claim_managed($1,$2)`, [m, u]);
ok('BEFORE 024: claimed name is not kept (bug reproduced)', (await getName(u)) === null, String(await getName(u)));

try {
  await db.exec(mig);
  await db.exec(mig);
  ok('migration applies twice without error', true);
} catch (e) {
  ok('migration applies twice', false, e.message);
}

m = await mkManaged("Amy & David's collective", null);
u = await newOwner('b@x.test', 'Claimer B');
const r = (await q(`select private.claim_managed($1,$2) r`, [m, u]))[0].r;
ok(`AFTER: claimer keeps "Amy & David's collective"`, (await getName(u)) === "Amy & David's collective", await getName(u));
ok('AFTER: vehicles moved', r.vehicles === 1, JSON.stringify(r));

m = await mkManaged('Some Person', 'The Real Name');
u = await newOwner('c@x.test', 'Claimer C');
await db.query(`select private.claim_managed($1,$2)`, [m, u]);
ok('managed collection_name preferred', (await getName(u)) === 'The Real Name', await getName(u));

m = await mkManaged('Other Managed', null);
u = await newOwner('d@x.test', 'Claimer D');
await db.query(`update public.profiles set collection_name='My Own Name' where id=$1`, [u]);
await db.query(`select private.claim_managed($1,$2)`, [m, u]);
ok('claimer own name preserved', (await getName(u)) === 'My Own Name', await getName(u));

m = await mkManaged('X'.repeat(90), null);
u = await newOwner('e@x.test', 'Claimer E');
await db.query(`select private.claim_managed($1,$2)`, [m, u]);
ok('90-char name cut to 60', (await getName(u) || '').length === 60, String((await getName(u) || '').length));

await db.exec(rollback);
m = await mkManaged('After Rollback', null);
u = await newOwner('g@x.test', 'Claimer G');
await db.query(`select private.claim_managed($1,$2)`, [m, u]);
ok('rollback restores old behaviour', (await getName(u)) === null, String(await getName(u)));

await db.exec(mig);
m = await mkManaged('Reapplied', null);
u = await newOwner('h@x.test', 'Claimer H');
await db.query(`select private.claim_managed($1,$2)`, [m, u]);
ok('re-apply works after rollback', (await getName(u)) === 'Reapplied', await getName(u));
ok('backup table locked', (await q(`select relrowsecurity and relforcerowsecurity ok from pg_class where relname='backup_024_fn'`))[0].ok === true);

const bad = res.filter((x) => !x.pass).length;
console.log('TOTAL', res.length, 'FAILED', bad);
process.exit(bad ? 1 : 0);
