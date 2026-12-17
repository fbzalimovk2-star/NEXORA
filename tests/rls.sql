-- Run as a privileged tester in the NEXORA SQL editor, without a user JWT.
begin;
do $$
declare t text;
begin
 if to_regclass('nexora.principals') is not null or
    to_regprocedure('nexora.fingerprint()') is not null or
    has_schema_privilege('anon','nexora','USAGE') or
    has_function_privilege('anon','public.nexora_read(boolean)','EXECUTE') or
    has_function_privilege('anon','public.nexora_commit(bigint,text,jsonb)','EXECUTE') or
    has_function_privilege('anon','public.nexora_export(text)','EXECUTE')
 then raise exception 'Anonymous access or legacy principal'; end if;
 foreach t in array array['workspaces','profiles','memberships','preferences','customers','subscriptions','events','selection','audit_log'] loop
  if not (select relrowsecurity from pg_class where oid=('nexora.'||t)::regclass)
   or has_table_privilege('authenticated','nexora.'||t,'DELETE, TRUNCATE')
   or has_any_column_privilege('authenticated','nexora.'||t,'INSERT, UPDATE')
  then raise exception 'Unsafe grants or disabled RLS on %',t; end if;
 end loop;
end $$;
set local role authenticated;
do $$
begin
 if nexora.actor() is not null or public.nexora_read(true) is not null or
    exists(select from nexora.memberships) or exists(select from nexora.audit_log)
 then raise exception 'Access without a live session'; end if;
end $$;
rollback;
