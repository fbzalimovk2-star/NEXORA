-- Tables are outside the exposed schema. Only the two invoker RPCs are public.
create schema nexora;
revoke all on schema nexora from public;
grant usage on schema nexora to anon;
create function nexora.fingerprint() returns text language sql stable
security invoker set search_path='' as $$
 select encode(sha256(convert_to(token,'UTF8')),'hex')
 from (select current_setting('request.headers',true)::jsonb->>'x-nexora-development' as token) q
 where token ~ '^[a-f0-9]{64}$'
$$;
create table nexora.principals(
 id uuid primary key, fingerprint text unique check(fingerprint ~ '^[a-f0-9]{64}$'),
 revision bigint not null default 0 check(revision>=0)
);
alter table nexora.principals enable row level security;
create policy own on nexora.principals for select to anon using (fingerprint=(select nexora.fingerprint()));
create policy advance on nexora.principals for update to anon using (fingerprint=(select nexora.fingerprint())) with check(fingerprint=(select nexora.fingerprint()));
grant select,update(revision) on nexora.principals to anon;
create function nexora.owner_id() returns uuid language sql stable security invoker set search_path='' as $$
 select id from nexora.principals where fingerprint=(select nexora.fingerprint())
$$;
create table nexora.workspaces(
 id text primary key check(length(id) between 1 and 64),
 owner_id uuid not null references nexora.principals,
 name text not null check(length(btrim(name)) between 1 and 40),
 seed text not null check(seed in ('atlas','harbor','lumen','empty')),
 created_at timestamptz not null default now()
);
create unique index workspace_names on nexora.workspaces(owner_id,lower(name));
alter table nexora.workspaces enable row level security;
create policy scoped on nexora.workspaces for all to anon using (owner_id=(select nexora.owner_id())) with check(owner_id=(select nexora.owner_id()));
grant select,insert,update(name) on nexora.workspaces to anon;
create table nexora.profiles(
 workspace_id text references nexora.workspaces on delete cascade,
 id int check(id>=0),name text not null check(length(btrim(name)) between 1 and 40),
 primary key(workspace_id,id)
);
create unique index profile_names on nexora.profiles(workspace_id,lower(name));
create table nexora.memberships(
 workspace_id text,profile_id int,role text not null check(role in ('Admin','Analyst','Viewer')),
 primary key(workspace_id,profile_id),
 foreign key(workspace_id,profile_id) references nexora.profiles on delete cascade
);
create table nexora.preferences(
 workspace_id text primary key references nexora.workspaces on delete cascade,
 days int not null default 30 check(days in (7,30,90)),acting int not null default 0,
 selected boolean not null default false,
 foreign key(workspace_id,acting) references nexora.memberships deferrable initially deferred
);
create table nexora.customers(
 workspace_id text references nexora.workspaces on delete cascade,
 id int check(id>=0),name text not null check(length(btrim(name)) between 1 and 100),
 email text not null check(length(email)<=160 and position('@' in email)>1),
 segment text not null check(segment in ('Startup','Mid-market','Enterprise')),
 start_day int not null check(start_day between -610 and 0),
 minute int not null check(minute between 0 and 1439),
 archived boolean not null default false, original_name text,
 primary key(workspace_id,id)
);
create unique index company_names on nexora.customers(workspace_id,lower(name));
create unique index customer_contacts on nexora.customers(workspace_id,lower(email));
create index customer_segments on nexora.customers(workspace_id,segment,start_day);
create table nexora.subscriptions(
 workspace_id text,customer_id int,plan int not null check(plan between 0 and 2),
 end_day int check(end_day between -610 and 0),
 original_plan int check(original_plan between 0 and 2),original_end int,
 primary key(workspace_id,customer_id),
 foreign key(workspace_id,customer_id) references nexora.customers on delete cascade
);
create index plan_breakdown on nexora.subscriptions(workspace_id,plan) where end_day is null;
create table nexora.events(
 workspace_id text,customer_id int,seq bigint generated always as identity,
 day int not null check(day between -365 and 0),minute int not null check(minute between 0 and 1439),
 kind text not null check(kind in ('Create','Renew','Edit','Upgrade','Downgrade','Cancel','Reactivate','Archive','Restore')),
 plan int not null check(plan between 0 and 2),amount int not null check(amount>=0),
 change jsonb check(change is null or (jsonb_typeof(change)='object' and day=0)),
 primary key(workspace_id,seq),
 foreign key(workspace_id,customer_id) references nexora.customers on delete cascade
);
create index activity_dates on nexora.events(workspace_id,day desc,minute desc);
create index customer_history on nexora.events(workspace_id,customer_id,day);
create index changes on nexora.events(workspace_id,seq) where change is not null;
do $policy$
declare t text;
begin
 foreach t in array array['profiles','memberships','preferences','customers','subscriptions','events'] loop
 execute format('alter table nexora.%I enable row level security',t);
 execute format('create policy scoped on nexora.%I for all to anon using (workspace_id in (select id from nexora.workspaces)) with check (workspace_id in (select id from nexora.workspaces))',t);
 execute format('grant select,insert,update,delete on nexora.%I to anon',t);
 end loop;
end $policy$;
revoke all on all functions in schema nexora from public;
grant execute on all functions in schema nexora to anon;