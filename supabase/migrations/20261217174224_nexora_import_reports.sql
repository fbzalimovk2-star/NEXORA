-- Reuse the locked customer mutation for each subscription in one transaction.
alter table nexora.preferences add column reports jsonb not null default '[]';
create function nexora.batch(expected bigint,target text,cmd jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=nexora.actor(); actor_name text; access_role text; rev bigint;
 item jsonb; n int:=0; amt int; kind text:=cmd->>'type'; saved jsonb; preset jsonb:=cmd->'preset';
begin
 select revision into rev from nexora.workspaces where id=target and id in(select nexora.allowed()) for update;
 select m.role,p.name into access_role,actor_name from nexora.memberships m join nexora.profiles p
 on p.workspace_id=m.workspace_id and p.id=m.profile_id where m.workspace_id=target and m.user_id=actor;
 if actor is null or rev is null or target is distinct from nexora.selected() or access_role is null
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
revoke all on function nexora.batch(bigint,text,jsonb) from public,anon;
grant execute on function nexora.batch(bigint,text,jsonb) to authenticated;
create or replace function public.nexora_commit(expected bigint,target text,cmd jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
begin
 if target is distinct from nexora.selected() then raise insufficient_privilege; end if;
 if cmd->>'type' in ('import','saveReport','deleteReport') then
  perform nexora.batch(expected,target,cmd);
 else perform nexora.apply_change(expected,target,cmd); end if;
 return public.nexora_read(true);
end $$;
create or replace function public.nexora_read(with_data boolean default true)
returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
 'revision',selected.revision,'active',selected.id,
 'spaces',(select jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'seed',w.seed,'days',p.days,'reports',p.reports,
 'acting',(select count(*) from nexora.memberships m where m.workspace_id=w.id and m.profile_id<me.profile_id),
 'team',(select jsonb_agg(jsonb_build_object('id',f.id,'name',f.name,'role',m.role) order by f.id)
 from nexora.profiles f join nexora.memberships m on m.workspace_id=f.workspace_id and m.profile_id=f.id where f.workspace_id=w.id),
 'log',coalesce((select jsonb_agg(e.change order by e.seq) from nexora.events e where e.workspace_id=w.id and e.change is not null),'[]'::jsonb)
 ) order by w.created_at,w.id) from nexora.workspaces w join nexora.preferences p on p.workspace_id=w.id
 join nexora.memberships me on me.workspace_id=w.id and me.user_id=(select nexora.actor())),
 'audit',coalesce((select jsonb_agg(a order by a.id desc) from (
 select id,occurred_at,action,subject,details,actor_id from nexora.audit_log where workspace_id=selected.id order by id desc limit 30) a),'[]'::jsonb),
 'source',case when with_data then jsonb_build_object(
 'customers',coalesce((select jsonb_agg(jsonb_build_array(c.name,c.email,c.segment,c.start_day,c.minute,c.archived,s.plan,s.end_day,c.original_name,s.original_plan,s.original_end) order by c.id)
 from nexora.customers c join nexora.subscriptions s on s.workspace_id=c.workspace_id and s.customer_id=c.id where c.workspace_id=selected.id),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(jsonb_build_array(e.customer_id,e.day,e.amount,e.kind,e.plan,e.change->>'name') order by e.day desc,(e.change is not null) desc,e.minute desc,case when e.change is not null then e.seq end desc,e.customer_id)
 from nexora.events e where e.workspace_id=selected.id),'[]'::jsonb)
 ) end)

from nexora.workspaces selected where selected.id=(select nexora.selected())
$$;

