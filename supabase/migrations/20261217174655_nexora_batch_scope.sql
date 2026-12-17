create or replace function nexora.batch(expected bigint,target text,cmd jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=nexora.actor(); actor_name text; access_role text; rev bigint;
 item jsonb; n int:=0; amt int; kind text:=cmd->>'type'; saved jsonb; preset jsonb:=cmd->'preset';
begin
 select revision into rev from nexora.workspaces where id=target and id in(select nexora.allowed()) for update;
 select m.role,p.name into access_role,actor_name from nexora.memberships m join nexora.profiles p
 on p.workspace_id=m.workspace_id and p.id=m.profile_id where m.workspace_id=target and m.user_id=actor;
 if actor is null or rev is null or target is distinct from (
   select w.id from nexora.workspaces w join nexora.memberships m on m.workspace_id=w.id and m.user_id=actor
   left join nexora.selection s on s.workspace_id=w.id and s.user_id=actor
   order by s.user_id nulls last,w.created_at,w.id limit 1) or access_role is null
 or access_role='Viewer' or (kind='import' and access_role<>'Admin') then raise insufficient_privilege; end if;
 if rev is distinct from expected then raise exception 'Stale revision' using errcode='40001'; end if;
 if kind='import' then
  if jsonb_typeof(cmd->'rows') is distinct from 'array' or jsonb_array_length(cmd->'rows') not between 1 and 100 then raise exception 'Invalid batch'; end if;
  for item in select value from jsonb_array_elements(cmd->'rows') loop
   if item->>'kind' is distinct from 'Create' or jsonb_typeof(item->'email') is distinct from 'string'
    or jsonb_typeof(item->'name') is distinct from 'string' or jsonb_typeof(item->'id') is distinct from 'number'
    or jsonb_typeof(item->'plan') is distinct from 'number' or item->>'status' is null or item->>'status' not in ('Active','Canceled')
    or length(item->>'name')>60 or length(item->>'email')>100 or item->>'email' !~* '^[a-z0-9._+-]+@[a-z0-9.-]+[.]example$'
    or exists(select from nexora.customers where workspace_id=target and (lower(email)=lower(item->>'email') or lower(name)=lower(item->>'name')))
   then raise exception 'Invalid or duplicate import'; end if;
   perform nexora.apply_change(rev,target,jsonb_build_object('type','customer','change',item-'status'));
   rev:=rev+1;
   if item->>'status'='Canceled' then
    perform nexora.apply_change(rev,target,jsonb_build_object('type','customer','change',(item-'status')||'{"kind":"Cancel"}'::jsonb));
    rev:=rev+1;
   end if;
   n:=n+1;
  end loop;
  amt:=n;
 elsif kind in ('saveReport','deleteReport') then
  if jsonb_typeof(preset->'name') is distinct from 'string' or length(trim(preset->>'name')) not between 1 and 40 then raise exception 'Invalid name'; end if;
  select coalesce(jsonb_agg(r),'[]') into saved from nexora.preferences p cross join lateral jsonb_array_elements(p.reports) r
  where p.workspace_id=target and lower(r->>'name')<>lower(preset->>'name');
  if kind='saveReport' then
   if not coalesce(jsonb_array_length(saved)<25 and preset-array['name','s','e','mask']='{}'::jsonb
    and jsonb_typeof(preset->'s')='number' and jsonb_typeof(preset->'e')='number' and jsonb_typeof(preset->'mask')='number'
    and (preset->>'s')::int>=-179 and (preset->>'e')::int<=0 and (preset->>'s')::int<(preset->>'e')::int
    and (preset->>'mask')::int between 1 and 15,false) then raise exception 'Invalid report'; end if;
   saved:=saved||jsonb_build_array(preset);
  end if;
  update nexora.preferences set reports=saved where workspace_id=target;
  update nexora.workspaces set revision=revision+1 where id=target;
 else raise insufficient_privilege; end if;
 insert into nexora.audit_log(workspace_id,actor_id,action,subject,details)
 values(target,actor,kind,case when kind='import' then target else preset->>'name' end,jsonb_build_object('actor',actor_name,'count',amt));
end $$;

