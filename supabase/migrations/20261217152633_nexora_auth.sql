-- Replace the single development capability. No public registration grants membership.
drop function public.nexora_commit(bigint,text,jsonb,jsonb);
drop function public.nexora_read(boolean);
revoke all privileges on all tables in schema nexora from anon,authenticated,public;
revoke all privileges on schema nexora from anon,public;
do $$
declare t text;
begin
 foreach t in array array['workspaces','profiles','memberships','preferences','customers','subscriptions','events'] loop
 execute format('drop policy scoped on nexora.%I',t);
 end loop;
end $$;
drop function nexora.owner_id();
drop index nexora.workspace_names;
alter table nexora.workspaces drop column owner_id,add column revision bigint not null default 0;
create unique index workspace_names on nexora.workspaces(lower(name));
drop table nexora.principals;
drop function nexora.fingerprint();
alter table nexora.preferences drop column acting,drop column selected;
alter table nexora.memberships add column user_id uuid references auth.users(id) on delete restrict;
-- Bind pre-provisioned fictional identities once, by explicitly assigned profile slot.
-- Never derive access from a mutable email, display name, or user_metadata at runtime.
update nexora.memberships m set user_id=u.id from auth.users u,
 (values ('atlas',0,'alex.morgan'),('atlas',1,'sam.patel'),('atlas',2,'mia.chen'),
 ('harbor',0,'nina.reed'),('harbor',1,'luis.vega'),('harbor',2,'robin.shah'),
 ('lumen',0,'theo.park'),('lumen',1,'ella.ross'),('lumen',2,'max.davis')) a(ws,slot,alias)
 where m.workspace_id=a.ws and m.profile_id=a.slot
 and u.email=a.alias||'@nexora.example.com' and u.email_confirmed_at is not null;
alter table nexora.memberships alter column user_id set not null,add unique(user_id,workspace_id);
create table nexora.selection(
 user_id uuid primary key references auth.users(id) on delete cascade,
 workspace_id text not null,
 foreign key(user_id,workspace_id) references nexora.memberships(user_id,workspace_id) on delete cascade
);
create table nexora.audit_log(
 id bigint generated always as identity primary key,
 workspace_id text not null references nexora.workspaces(id),
 occurred_at timestamptz not null default clock_timestamp(),
 actor_id uuid not null,action text not null,subject text,
 details jsonb not null default '{}'::jsonb
);
create index audit_by_workspace on nexora.audit_log(workspace_id,id desc);
alter table nexora.audit_log enable row level security;
alter table nexora.selection enable row level security;

-- Check the signed user and the Auth session, including revocation before JWT expiry.
create function nexora.actor() returns uuid language sql stable security definer set search_path='' as $$
 select s.user_id from auth.sessions s join auth.users u on u.id=s.user_id
 where s.id=(auth.jwt()->>'session_id')::uuid and s.user_id=auth.uid()
 and (s.not_after is null or s.not_after>now())
 and u.deleted_at is null and not u.is_anonymous and u.email_confirmed_at is not null
 and (u.banned_until is null or u.banned_until<=now())
$$;
create function nexora.allowed(admin_only boolean default false) returns setof text
 language sql stable security definer set search_path='' as $$
 select workspace_id from nexora.memberships where user_id=(select nexora.actor())
 and (not admin_only or role='Admin')
$$;
create policy self on nexora.selection for select to authenticated using(user_id=(select nexora.actor()));
create policy scoped on nexora.workspaces for select to authenticated using(id in(select nexora.allowed()));
create policy admins on nexora.audit_log for select to authenticated using(workspace_id in(select nexora.allowed(true)));
do $$
declare t text;
begin
 foreach t in array array['profiles','memberships','preferences','customers','subscriptions','events'] loop
 execute format('create policy scoped on nexora.%I for select to authenticated using (workspace_id in(select nexora.allowed()))',t);
 end loop;
end $$;
grant usage on schema nexora to authenticated;
grant select on all tables in schema nexora to authenticated;
create function nexora.selected() returns text language sql stable security invoker set search_path='' as $$
 select w.id from nexora.workspaces w
 left join nexora.selection s on s.workspace_id=w.id
 order by s.user_id nulls last,w.created_at,w.id limit 1
$$;

create function public.nexora_read(with_data boolean default true)
returns jsonb language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
 'revision',selected.revision,'active',selected.id,
 'spaces',(select jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'seed',w.seed,'days',p.days,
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
-- No direct DML grants. Derive the actor and the change from the database, never a caller-supplied next state.
create function nexora.apply_change(expected bigint,target text,cmd jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare
 actor uuid:=nexora.actor(); op text:=cmd->>'type'; wid text:=target;
 item jsonb:=cmd->'change'; cid int; tier int; action text;
 member uuid; slot int; previous text; current_revision bigint; actor_name text;
 subject_id text; info jsonb:='{}'; actor_role text;
begin
 if actor is null or op is null then raise insufficient_privilege; end if;
 select revision into current_revision from nexora.workspaces where id=target
 and exists(select 1 from nexora.memberships where workspace_id=target and user_id=actor) for update;
 select m.role,p.name into actor_role,actor_name from nexora.memberships m
 join nexora.profiles p on p.workspace_id=m.workspace_id and p.id=m.profile_id
 where m.workspace_id=target and m.user_id=actor;
 if current_revision is null or actor_role is null then raise insufficient_privilege; end if;
 if op='switch' then
   wid:=cmd->>'id';
   if not exists(select 1 from nexora.memberships where workspace_id=wid and user_id=actor) then raise insufficient_privilege; end if;
 elsif actor_role<>'Admin' then raise insufficient_privilege;
 elsif current_revision is distinct from expected then raise exception 'Stale revision' using errcode='40001';
 elsif op='create' then
  wid:=(cmd->>'id')::uuid::text;
  insert into nexora.workspaces(id,name,seed) values(wid,btrim(cmd->>'name'),'empty');
  insert into nexora.profiles values(wid,0,actor_name);
  insert into nexora.memberships(workspace_id,profile_id,role,user_id) values(wid,0,'Admin',actor);
  insert into nexora.preferences(workspace_id) values(wid);
  info:=jsonb_build_object('name',cmd->>'name');
 elsif op='settings' then
  info:=jsonb_build_object('name',cmd->>'name','days',(cmd->>'days')::int);
  update nexora.workspaces set name=btrim(cmd->>'name') where id=wid;
  update nexora.preferences set days=(cmd->>'days')::int where workspace_id=wid;
 elsif op='add' then
  select id into member from auth.users where lower(email)=lower(btrim(cmd->>'email'))
   and email_confirmed_at is not null and deleted_at is null and not is_anonymous;
  if member is null or member=actor then raise exception 'Invalid account'; end if;
  select coalesce(max(id),-1)+1 into slot from nexora.profiles where workspace_id=wid;
  insert into nexora.profiles values(wid,slot,btrim(cmd->>'name'));
  insert into nexora.memberships(workspace_id,profile_id,role,user_id) values(wid,slot,cmd->>'role',member);
  info:=jsonb_build_object('role',cmd->>'role');
 elsif op in ('role','remove') then
  slot:=(cmd->>'memberId')::int;
  select m.user_id,m.role into member,previous from nexora.memberships m where m.workspace_id=wid and m.profile_id=slot;
  if member is null or member=actor then raise insufficient_privilege; end if;
  info:=jsonb_build_object('previous',previous,'role',case when op='role' then cmd->>'role' end);
  if op='role' then
   update nexora.memberships set role=cmd->>'role' where workspace_id=wid and profile_id=slot;
  else
   delete from nexora.profiles where workspace_id=wid and id=slot;
  end if;
 elsif op='customer' then
  if item is null then raise exception 'Missing change'; end if;
  if item<>'null'::jsonb and (jsonb_typeof(item)<>'object' or not(item ?& array['name','plan','id','segment','kind','email'])
    or item-array['name','plan','id','segment','kind','email']<>'{}'::jsonb or (item->>'name') ~ '^[[:space:]]*[=+@-]'
    or (item->>'email') !~ '^[^@[:space:]]+@[^@[:space:]]+[.][^@[:space:]]+$') then raise exception 'Invalid input'; end if;
  if item='null'::jsonb then
   delete from nexora.events where workspace_id=wid and change is not null;
   delete from nexora.customers where workspace_id=wid and original_name is null;
   update nexora.customers set name=original_name,archived=false,email='team@'||lower(replace(original_name,' ',''))||'.example',
    segment=(array['Startup','Mid-market','Enterprise'])[id%3+1] where workspace_id=wid;
   update nexora.subscriptions set plan=original_plan,end_day=original_end where workspace_id=wid;
  else
   cid:=(item->>'id')::int; tier:=(item->>'plan')::int; action:=item->>'kind';
   if action='Create' then
    if cid<>(select count(*) from nexora.customers where workspace_id=wid) then raise exception 'Invalid id'; end if;
    insert into nexora.customers(workspace_id,id,name,email,segment,start_day,minute) values(wid,cid,item->>'name',item->>'email',item->>'segment',0,1439);
    insert into nexora.subscriptions(workspace_id,customer_id,plan) values(wid,cid,tier);
   else
    update nexora.customers set name=item->>'name',email=item->>'email',segment=item->>'segment',archived=action='Archive'
     where workspace_id=wid and id=cid and archived=(action='Restore');
    if not found then raise exception 'Unavailable customer'; end if;
    update nexora.subscriptions set plan=tier,end_day=case when action='Reactivate' then null when action in ('Cancel','Archive') then least(0,end_day) else end_day end
     where workspace_id=wid and customer_id=cid and case action
      when 'Upgrade' then tier<plan and end_day is null
      when 'Downgrade' then tier>plan and end_day is null
      when 'Cancel' then tier=plan and end_day is null
      when 'Reactivate' then tier=plan and end_day is not null
      else action in ('Archive','Edit','Restore') and tier=plan end;
    if not found then raise exception 'Invalid subscription transition'; end if;
   end if;
   insert into nexora.events(workspace_id,customer_id,day,minute,kind,plan,amount,change)
   values(wid,cid,0,1439,action,tier,case when action in ('Create','Reactivate') then (array[249,99,39])[tier+1] else 0 end,item);
  end if;

  op:='customer.'||coalesce(action,'reset');subject_id:=cid::text;
  info:=jsonb_strip_nulls(jsonb_build_object('plan',tier));
 else raise insufficient_privilege;
 end if;
 if op in ('switch','create') then
  insert into nexora.selection values(actor,wid) on conflict(user_id) do update set workspace_id=excluded.workspace_id;
 end if;
 if op<>'switch' then update nexora.workspaces set revision=revision+1 where id=wid; end if;
 insert into nexora.audit_log(workspace_id,actor_id,action,subject,details)
 values(wid,actor,op,coalesce(subject_id,member::text,wid),info||jsonb_build_object('actor',actor_name));
end $$;

create function public.nexora_commit(expected bigint,target text,cmd jsonb)
returns jsonb language plpgsql volatile security invoker set search_path='' as $$
begin
 if target is distinct from nexora.selected() then raise insufficient_privilege; end if;
 perform nexora.apply_change(expected,target,cmd);
 return public.nexora_read(true);
end $$;
create function public.nexora_export(target text)
returns jsonb language plpgsql stable security invoker set search_path='' as $$
begin
 if target is distinct from nexora.selected() or not exists(
 select 1 from nexora.memberships where workspace_id=target and user_id=(select nexora.actor()) and role in ('Admin','Analyst')
 ) then raise insufficient_privilege; end if;
 return public.nexora_read(true);
end $$;
revoke all on all functions in schema nexora from public,anon,authenticated;
grant execute on function nexora.actor(),nexora.allowed(boolean),nexora.selected(),nexora.apply_change(bigint,text,jsonb) to authenticated;
revoke all on function public.nexora_read(boolean),public.nexora_commit(bigint,text,jsonb),public.nexora_export(text) from public,anon,authenticated;
grant execute on function public.nexora_read(boolean),public.nexora_commit(bigint,text,jsonb),public.nexora_export(text) to authenticated;