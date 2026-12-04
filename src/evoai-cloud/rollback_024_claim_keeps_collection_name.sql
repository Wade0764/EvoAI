-- Restores private.claim_managed to the definition saved by migration_024 (idempotent; no-op if no backup row).
do $$ declare d text; begin
  select def into d from private.backup_024_fn where name = 'private.claim_managed(uuid,uuid)';
  if d is not null then execute d; end if;
end $$;
