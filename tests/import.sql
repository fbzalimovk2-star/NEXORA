-- Transactional test against the fictional Lumen fixture. No persistent changes.
begin;
do $$
declare uid uuid; sid uuid:=gen_random_uuid();
begin
 select user_id into strict uid from nexora.memberships where workspace_id='lumen' and profile_id=0;
 insert into auth.sessions(id,user_id,created_at,updated_at) values(sid,uid,now(),now());
 perform set_config('request.jwt.claims',jsonb_build_object('sub',uid,'session_id',sid)::text,true);
end $$;
set local role authenticated;
do $$
declare
 rev bigint; cid int; item jsonb; result jsonb; rejected boolean:=false;
begin
 select revision into strict rev from nexora.workspaces where id='lumen';
 select count(*) into cid from nexora.customers where workspace_id='lumen';
 item:=jsonb_build_object('name','Inlet QA','email','qa@inlet.example','segment','Startup','plan',1,'kind','Create','id',cid,'status','Active');
 begin
 perform public.nexora_commit(rev,'lumen',jsonb_build_object('type','import','rows',jsonb_build_array(item,item)));
 exception when others then rejected:=true;
 end;
 if not rejected or exists(select from nexora.customers where workspace_id='lumen' and id=cid) then raise exception 'Rollback failed';end if;
 result:=public.nexora_commit(rev,'lumen',jsonb_build_object('type','import','rows',jsonb_build_array(item,item||jsonb_build_object('name','Beryl QA','email','qa@beryl.example','id',cid+1,'status','Canceled'))));
 if (result#>>'{audit,0,action}') is distinct from 'import' or jsonb_array_length(result#>'{source,customers}')<>cid+2
 or (select sum(amount) from nexora.events where workspace_id='lumen' and customer_id>=cid) is distinct from 198::bigint
 or (select count(*) from nexora.subscriptions where workspace_id='lumen' and customer_id>=cid and end_day is null)<>1
 then raise exception 'Import reconciliation failed';end if;
end $$;
rollback;
