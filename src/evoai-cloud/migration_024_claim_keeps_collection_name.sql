-- Separate from migration_024_price_lists.sql (tech price lists, also not applied to live).
-- This file only replaces private.claim_managed and stores the previous body in private.backup_024_fn.
-- Rollback for this change is rollback_024_claim_keeps_collection_name.sql, not rollback_024.sql.
-- Do not run this on the live project until Wade approves it.

-- migration_024: when a managed client's collection is claimed, the new owner keeps the collection's name.
-- Before: claim_managed() copied only phone, so a claimed "Amy & David's collective" showed as "The <claimer> Collection".
-- After:  profiles.collection_name of the claimer = their own custom name if they already have one,
--         else the managed profile's collection_name, else the managed profile's display_name (trimmed, max 60).
-- The owner can still rename it later (set_collection_name). Only private.claim_managed changes. Idempotent. NOT applied to live.
-- Rollback: rollback_024_claim_keeps_collection_name.sql (restores the saved copy of the old function).

-- 0. backup: exact current definition, saved once (RLS on, no grants, like the other private.backup_* tables)
create table if not exists private.backup_024_fn (name text primary key, def text not null, saved_at timestamptz not null default now());
alter table private.backup_024_fn enable row level security;
alter table private.backup_024_fn force row level security;
revoke all on private.backup_024_fn from public, anon, authenticated;
insert into private.backup_024_fn(name, def)
select 'private.claim_managed(uuid,uuid)', pg_get_functiondef('private.claim_managed(uuid,uuid)'::regprocedure)
on conflict (name) do nothing;

-- 1. claim_managed = the live definition + one statement (marked NEW)
create or replace function private.claim_managed(p_managed uuid, p_uid uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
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
  -- NEW: keep the collection's name (never overwrite a name the claimer already chose)
  update public.profiles
     set collection_name = coalesce(collection_name,
           nullif(btrim(left(btrim(coalesce(m.collection_name, m.display_name, '')), 60)), ''))
   where id = p_uid;

  insert into public.audit_log (actor_id, action, entity_table, entity_id, owner_id, details)
  values (p_uid, 'managed_client_claimed', 'profiles', p_managed, p_uid, jsonb_build_object('vehicles', n_veh, 'managed_by', m.managed_by));

  return jsonb_build_object('managed_id', p_managed, 'owner_id', p_uid, 'vehicles', n_veh, 'tech_id', m.managed_by);
end $function$;
