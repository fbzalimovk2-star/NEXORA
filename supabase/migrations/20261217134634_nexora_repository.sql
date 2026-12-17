-- Dev-only capability. A public key without the server header matches zero principals.
create function public.nexora_read(with_data boolean default true) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
 'revision',pr.revision,'active',selected.workspace_id,
 'spaces',(select jsonb_agg(jsonb_build_object('id',w.id,'name',w.name,'seed',w.seed,'days',p.days,'acting',p.acting,
 'team',(select jsonb_agg(jsonb_build_object('name',f.name,'role',m.role) order by f.id)
 from nexora.profiles f join nexora.memberships m on m.workspace_id=f.workspace_id and m.profile_id=f.id where f.workspace_id=w.id),
 'log',coalesce((select jsonb_agg(e.change order by e.seq) from nexora.events e where e.workspace_id=w.id and e.change is not null),'[]'::jsonb)
 ) order by w.created_at,w.id) from nexora.workspaces w join nexora.preferences p on p.workspace_id=w.id),
 'source',case when with_data then jsonb_build_object(
 'customers',coalesce((select jsonb_agg(jsonb_build_array(c.name,c.email,c.segment,c.start_day,c.minute,c.archived,s.plan,s.end_day,c.original_name,s.original_plan,s.original_end) order by c.id)
 from nexora.customers c join nexora.subscriptions s on s.workspace_id=c.workspace_id and s.customer_id=c.id where c.workspace_id=selected.workspace_id),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(jsonb_build_array(e.customer_id,e.day,e.amount,e.kind,e.plan,e.change->>'name') order by e.day desc,(e.change is not null) desc,e.minute desc,case when e.change is not null then e.seq end desc,e.customer_id)
 from nexora.events e where e.workspace_id=selected.workspace_id),'[]'::jsonb)
 ) end)
from nexora.principals pr cross join nexora.preferences selected where selected.selected and pr.id=(select nexora.owner_id())
$$;

create function public.nexora_commit(expected bigint, target text, cmd jsonb, result jsonb) returns jsonb
language plpgsql volatile security invoker set search_path='' as $$
declare
 op text:=cmd->>'type';
 wid text:=target;
 item jsonb:=cmd->'change';
 cid int;
 tier int;
 action text;
begin
 update nexora.principals set revision=revision+1 where id=nexora.owner_id() and revision=expected;
 if not found then raise exception 'Revision conflict' using errcode='40001'; end if;
 if not exists (select 1 from nexora.preferences p join nexora.memberships m on m.workspace_id=p.workspace_id and m.profile_id=p.acting
 where p.workspace_id=target and p.selected and (m.role='Admin' or op in ('switch','preview'))) then raise insufficient_privilege; end if;
 if op='create' then
  wid:=cmd->>'id';
  insert into nexora.workspaces(id,owner_id,name,seed) values(wid,nexora.owner_id(),result->>'name','empty');
  insert into nexora.preferences(workspace_id) values(wid);
 end if;
 if op in ('switch','create') then
  update nexora.preferences set selected=false where selected;
  update nexora.preferences set selected=true where workspace_id=cmd->>'id';
  if not found then raise insufficient_privilege; end if;
 elsif op='settings' then
  update nexora.workspaces set name=result->>'name' where id=wid;
  update nexora.preferences set days=(result->>'days')::int where workspace_id=wid;
 elsif op='preview' then
  update nexora.preferences set acting=(cmd->>'index')::int where workspace_id=wid;
 elsif op='customer' then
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
 elsif op not in ('add','remove','role') then raise exception 'Unknown operation';
 end if;
 if op in ('create','add','remove','role') then
  if result->>'id' is distinct from wid then raise insufficient_privilege; end if;
  delete from nexora.profiles where workspace_id=wid;
  insert into nexora.profiles(workspace_id,id,name)
   select wid,n-1,v->>'name' from jsonb_array_elements(result->'team') with ordinality t(v,n);
  insert into nexora.memberships(workspace_id,profile_id,role)
   select wid,n-1,v->>'role' from jsonb_array_elements(result->'team') with ordinality t(v,n);
  update nexora.preferences set acting=(result->>'acting')::int where workspace_id=wid;
  if not exists(select 1 from nexora.memberships where workspace_id=wid and role='Admin') then raise exception 'Admin required'; end if;
 end if;
 return public.nexora_read(true);
end $$;
revoke all on function public.nexora_read(boolean),public.nexora_commit(bigint,text,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.nexora_read(boolean),public.nexora_commit(bigint,text,jsonb,jsonb) to anon;