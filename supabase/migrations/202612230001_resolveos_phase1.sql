create extension if not exists pgcrypto;

create type public.app_role as enum ('customer','agent','supervisor');
create type public.ticket_category as enum ('billing','technical','account','delivery','general');
create type public.ticket_priority as enum ('P1','P2','P3','P4');
create type public.ticket_status as enum ('OPEN','IN_PROGRESS','RESOLVED','CLOSED');
create type public.agent_availability as enum ('available','busy','offline');
create type public.message_type as enum ('customer','agent','internal_note');

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 100),
  role public.app_role not null default 'customer',
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.agents (
  id uuid primary key default gen_random_uuid(), profile_id uuid unique references public.profiles(id) on delete set null,
  display_name text not null check (char_length(display_name) between 1 and 100),
  availability public.agent_availability not null default 'available', capacity int not null default 8 check (capacity between 1 and 100),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.agent_skills (
  agent_id uuid not null references public.agents(id) on delete cascade, category public.ticket_category not null,
  primary key(agent_id,category)
);
create table public.tickets (
  id uuid primary key default gen_random_uuid(), public_reference text not null unique default ('ROS-' || upper(substr(encode(gen_random_bytes(5),'hex'),1,8))),
  customer_id uuid not null references public.profiles(id), subject text not null check (char_length(subject) between 3 and 160),
  description text not null check (char_length(description) between 10 and 12000), category public.ticket_category not null default 'general',
  priority public.ticket_priority not null default 'P3', status public.ticket_status not null default 'OPEN',
  assigned_agent_id uuid references public.agents(id) on delete set null, classification_source text not null default 'rules' check(classification_source='rules'),
  classification_explanation text not null default '', classification_signals text[] not null default '{}', rule_confidence numeric(4,3) not null default .35 check(rule_confidence between 0 and 1),
  priority_score int not null default 0, priority_explanation text not null default '', response_due_at timestamptz not null,
  resolution_due_at timestamptz not null, first_response_at timestamptz, resolved_at timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(), version int not null default 1
);
create table public.ticket_messages (
  id uuid primary key default gen_random_uuid(), ticket_id uuid not null references public.tickets(id) on delete cascade,
  author_id uuid not null references public.profiles(id), body text not null check(char_length(body) between 1 and 12000),
  message_type public.message_type not null, created_at timestamptz not null default now()
);
create table public.ticket_events (
  id bigint generated always as identity primary key, ticket_id uuid not null references public.tickets(id) on delete cascade,
  event_type text not null check(event_type in ('TICKET_CREATED','TICKET_CLASSIFIED','PRIORITY_ASSIGNED','AGENT_ASSIGNED','AGENT_REASSIGNED','STATUS_CHANGED','PUBLIC_REPLY_ADDED','INTERNAL_NOTE_ADDED','TICKET_RESOLVED','TICKET_REOPENED','PRIORITY_CHANGED')),
  actor_id uuid references public.profiles(id), metadata jsonb not null default '{}', created_at timestamptz not null default now()
);
create table public.ticket_intake_limits (
 customer_id uuid not null references public.profiles(id) on delete cascade,
 window_start timestamptz not null, request_count int not null default 1 check(request_count between 1 and 10),
 primary key(customer_id,window_start)
);
alter table public.ticket_intake_limits enable row level security;
revoke all on public.ticket_intake_limits from anon,authenticated;
create index tickets_status_created_idx on public.tickets(status,created_at desc);
create index tickets_priority_created_idx on public.tickets(priority,created_at desc);
create index tickets_agent_status_idx on public.tickets(assigned_agent_id,status);
create index tickets_category_created_idx on public.tickets(category,created_at desc);
create index ticket_events_timeline_idx on public.ticket_events(ticket_id,created_at,id);
create index ticket_messages_public_idx on public.ticket_messages(ticket_id,created_at) where message_type <> 'internal_note';

create function public.current_role() returns public.app_role language sql stable security definer set search_path=public as $$ select role from public.profiles where id=auth.uid() $$;
create function public.handle_new_user() returns trigger language plpgsql security definer set search_path=public as $$ begin insert into public.profiles(id,display_name,role) values(new.id,coalesce(new.raw_user_meta_data->>'display_name',split_part(new.email,'@',1)),'customer'); return new; end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();
create function public.is_ticket_visible(ticket_customer uuid, ticket_agent uuid) returns boolean language sql stable security definer set search_path=public as $$ select public.current_role()='supervisor' or ticket_customer=auth.uid() or (public.current_role()='agent' and exists(select 1 from public.agents a where a.id=ticket_agent and a.profile_id=auth.uid())) $$;

alter table public.profiles enable row level security;
alter table public.agents enable row level security;
alter table public.agent_skills enable row level security;
alter table public.tickets enable row level security;
alter table public.ticket_messages enable row level security;
alter table public.ticket_events enable row level security;
create policy profile_read_self_or_supervisor on public.profiles for select to authenticated using(id=auth.uid() or public.current_role()='supervisor');
create policy profile_update_self_name on public.profiles for update to authenticated using(id=auth.uid()) with check(id=auth.uid() and role=public.current_role());
create policy agents_read_staff on public.agents for select to authenticated using(public.current_role() in ('agent','supervisor'));
create policy agents_manage_supervisor on public.agents for all to authenticated using(public.current_role()='supervisor') with check(public.current_role()='supervisor');
create policy skills_read_staff on public.agent_skills for select to authenticated using(public.current_role() in ('agent','supervisor'));
create policy skills_manage_supervisor on public.agent_skills for all to authenticated using(public.current_role()='supervisor') with check(public.current_role()='supervisor');
create policy tickets_read_authorized on public.tickets for select to authenticated using(public.is_ticket_visible(customer_id,assigned_agent_id));
create policy tickets_customer_insert on public.tickets for insert to authenticated with check(customer_id=auth.uid() and assigned_agent_id is null and status='OPEN');
create policy messages_read_authorized on public.ticket_messages for select to authenticated using(exists(select 1 from public.tickets t where t.id=ticket_id and public.is_ticket_visible(t.customer_id,t.assigned_agent_id)) and (message_type<>'internal_note' or public.current_role() in ('agent','supervisor')));
create policy messages_insert_authorized on public.ticket_messages for insert to authenticated with check(author_id=auth.uid() and exists(select 1 from public.tickets t where t.id=ticket_id and (t.customer_id=auth.uid() or public.current_role()='supervisor' or (public.current_role()='agent' and t.assigned_agent_id in(select id from public.agents where profile_id=auth.uid())))) and ((public.current_role()='customer' and message_type='customer') or (public.current_role()='agent' and message_type='agent') or (public.current_role()='supervisor' and message_type in ('agent','internal_note'))));
create policy events_read_authorized on public.ticket_events for select to authenticated using(exists(select 1 from public.tickets t where t.id=ticket_id and public.is_ticket_visible(t.customer_id,t.assigned_agent_id)) and (public.current_role() in('agent','supervisor') or event_type not in ('INTERNAL_NOTE_ADDED')));
revoke insert,update,delete on public.ticket_events from authenticated;
revoke update on public.profiles from authenticated;
grant update(display_name) on public.profiles to authenticated;
revoke update on public.tickets from authenticated;

create function public.create_ticket_intake(p_subject text,p_description text,p_category public.ticket_category,p_priority public.ticket_priority,p_classification text,p_signals text[],p_confidence numeric,p_score int,p_priority_explanation text,p_response_minutes int,p_resolution_minutes int)
returns public.tickets language plpgsql security definer set search_path=public as $$
declare t public.tickets; chosen public.agents; load_count int; attempts int;
begin
 if auth.uid() is null or public.current_role()<>'customer' then raise exception 'customer role required' using errcode='42501'; end if;
 if char_length(p_subject) not between 3 and 160 or char_length(p_description) not between 10 and 12000 then raise exception 'invalid ticket input' using errcode='22023'; end if;
 insert into public.ticket_intake_limits(customer_id,window_start,request_count) values(auth.uid(),date_trunc('hour',now()),1)
 on conflict(customer_id,window_start) do update set request_count=public.ticket_intake_limits.request_count+1
 where public.ticket_intake_limits.request_count<10 returning request_count into attempts;
 if attempts is null then raise exception 'ticket submission limit reached' using errcode='P0001'; end if;
 -- Serialize candidate selection; row lock and recheck workload prevent concurrent over-allocation.
 for chosen in select a.* from public.agents a join public.agent_skills s on s.agent_id=a.id and s.category=p_category where a.availability='available' order by a.id for update of a loop
   select count(*) into load_count from public.tickets where assigned_agent_id=chosen.id and status in ('OPEN','IN_PROGRESS');
   if load_count < chosen.capacity then exit; end if;
   chosen := null;
 end loop;
 insert into public.tickets(customer_id,subject,description,category,priority,status,assigned_agent_id,classification_explanation,classification_signals,rule_confidence,priority_score,priority_explanation,response_due_at,resolution_due_at)
 values(auth.uid(),p_subject,p_description,p_category,p_priority,'OPEN',chosen.id,p_classification,p_signals,p_confidence,p_score,p_priority_explanation,now()+make_interval(mins=>p_response_minutes),now()+make_interval(mins=>p_resolution_minutes)) returning * into t;
 insert into public.ticket_messages(ticket_id,author_id,body,message_type) values(t.id,auth.uid(),p_description,'customer');
 insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(t.id,auth.uid(),'TICKET_CREATED',jsonb_build_object('public_reference',t.public_reference));
 insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(t.id,auth.uid(),'TICKET_CLASSIFIED',jsonb_build_object('category',p_category,'signals',p_signals,'explanation',p_classification));
 insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(t.id,auth.uid(),'PRIORITY_ASSIGNED',jsonb_build_object('priority',p_priority,'score',p_score,'reasons',p_priority_explanation));
 if chosen.id is not null then insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(t.id,auth.uid(),'AGENT_ASSIGNED',jsonb_build_object('agent_id',chosen.id,'reason','Available category skill and capacity')); end if;
 return t;
end $$;
revoke all on function public.create_ticket_intake(text,text,public.ticket_category,public.ticket_priority,text,text[],numeric,int,text,int,int) from public;
grant execute on function public.create_ticket_intake(text,text,public.ticket_category,public.ticket_priority,text,text[],numeric,int,text,int,int) to authenticated;

create function public.transition_ticket(p_ticket uuid,p_to public.ticket_status,p_expected_version int) returns public.tickets language plpgsql security definer set search_path=public as $$
declare t public.tickets; r public.app_role; allowed boolean; old_status public.ticket_status;
begin
 r:=public.current_role();
 select * into t from public.tickets where id=p_ticket for update;
 if not found or not public.is_ticket_visible(t.customer_id,t.assigned_agent_id) then raise exception 'ticket not found' using errcode='P0002'; end if;
 if r='customer' or (r='agent' and t.assigned_agent_id not in(select id from public.agents where profile_id=auth.uid())) then raise exception 'not authorized' using errcode='42501'; end if;
 if t.version<>p_expected_version then raise exception 'ticket changed; refresh and retry' using errcode='40001'; end if;
 old_status:=t.status;
 allowed := (t.status='OPEN' and p_to in('IN_PROGRESS','RESOLVED')) or (t.status='IN_PROGRESS' and p_to='RESOLVED') or (t.status='RESOLVED' and p_to in('OPEN','CLOSED'));
 if not allowed then raise exception 'invalid status transition' using errcode='22023'; end if;
 update public.tickets set status=p_to, resolved_at=case when p_to='RESOLVED' then now() when p_to='OPEN' then null else resolved_at end, updated_at=now(),version=version+1 where id=p_ticket returning * into t;
 insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(t.id,auth.uid(),case when p_to='RESOLVED' then 'TICKET_RESOLVED' when old_status='RESOLVED' and p_to='OPEN' then 'TICKET_REOPENED' else 'STATUS_CHANGED' end,jsonb_build_object('from',old_status,'to',p_to));
 return t;
end $$;
revoke all on function public.transition_ticket(uuid,public.ticket_status,int) from public;
grant execute on function public.transition_ticket(uuid,public.ticket_status,int) to authenticated;

create function public.record_first_response(p_ticket uuid) returns void language plpgsql security definer set search_path=public as $$
declare t public.tickets;
begin
 select * into t from public.tickets where id=p_ticket for update;
 if not found or public.current_role()<>'agent' or t.assigned_agent_id not in(select id from public.agents where profile_id=auth.uid()) then raise exception 'not authorized' using errcode='42501'; end if;
 if t.first_response_at is null then update public.tickets set first_response_at=now(),updated_at=now(),version=version+1 where id=p_ticket; end if;
end $$;
revoke all on function public.record_first_response(uuid) from public;
grant execute on function public.record_first_response(uuid) to authenticated;

create function public.add_ticket_message(p_ticket uuid,p_body text,p_internal boolean default false) returns public.ticket_messages language plpgsql security definer set search_path=public as $$
declare t public.tickets; k public.message_type; m public.ticket_messages;
begin
 if auth.uid() is null or char_length(trim(p_body)) not between 1 and 12000 then raise exception 'invalid message' using errcode='22023'; end if;
 select * into t from public.tickets where id=p_ticket for update;
 if not found or not public.is_ticket_visible(t.customer_id,t.assigned_agent_id) or t.status='CLOSED' then raise exception 'ticket not found or closed' using errcode='P0002'; end if;
 if public.current_role()='customer' then
   if p_internal or t.customer_id<>auth.uid() then raise exception 'not authorized' using errcode='42501'; end if; k:='customer';
 elsif public.current_role()='agent' then
   if t.assigned_agent_id not in(select id from public.agents where profile_id=auth.uid()) then raise exception 'not authorized' using errcode='42501'; end if; k:=case when p_internal then 'internal_note'::public.message_type else 'agent'::public.message_type end;
 elsif public.current_role()='supervisor' then k:=case when p_internal then 'internal_note'::public.message_type else 'agent'::public.message_type end;
 else raise exception 'not authorized' using errcode='42501';
 end if;
 insert into public.ticket_messages(ticket_id,author_id,body,message_type) values(p_ticket,auth.uid(),trim(p_body),k) returning * into m;
 insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(p_ticket,auth.uid(),case when p_internal then 'INTERNAL_NOTE_ADDED' else 'PUBLIC_REPLY_ADDED' end,'{}');
 if not p_internal and public.current_role()='agent' and t.first_response_at is null then update public.tickets set first_response_at=now(),updated_at=now(),version=version+1 where id=p_ticket; end if;
 return m;
end $$;
revoke all on function public.add_ticket_message(uuid,text,boolean) from public;
grant execute on function public.add_ticket_message(uuid,text,boolean) to authenticated;

create function public.assign_ticket(p_ticket uuid,p_agent uuid) returns public.tickets language plpgsql security definer set search_path=public as $$
declare t public.tickets; a public.agents; load_count int; old_agent uuid;
begin
 if public.current_role()<>'supervisor' then raise exception 'supervisor role required' using errcode='42501'; end if;
 select * into t from public.tickets where id=p_ticket for update;
 if not found then raise exception 'ticket not found' using errcode='P0002'; end if;
 old_agent:=t.assigned_agent_id;
 if p_agent is not null then
   select * into a from public.agents where id=p_agent for update;
   if not found or a.availability<>'available' or not exists(select 1 from public.agent_skills where agent_id=p_agent and category=t.category) then raise exception 'agent is unavailable or lacks this skill' using errcode='22023'; end if;
   select count(*) into load_count from public.tickets where assigned_agent_id=p_agent and status in('OPEN','IN_PROGRESS') and id<>p_ticket;
   if load_count>=a.capacity then raise exception 'agent capacity is full' using errcode='22023'; end if;
 end if;
 update public.tickets set assigned_agent_id=p_agent,updated_at=now(),version=version+1 where id=p_ticket returning * into t;
 insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(p_ticket,auth.uid(),case when old_agent is null then 'AGENT_ASSIGNED' else 'AGENT_REASSIGNED' end,jsonb_build_object('from',old_agent,'to',p_agent,'reason','Supervisor assignment'));
 return t;
end $$;
revoke all on function public.assign_ticket(uuid,uuid) from public;
grant execute on function public.assign_ticket(uuid,uuid) to authenticated;

create function public.override_ticket_priority(p_ticket uuid,p_priority public.ticket_priority,p_reason text) returns public.tickets language plpgsql security definer set search_path=public as $$
declare t public.tickets; response_m int; resolution_m int;
begin
 if public.current_role()<>'supervisor' then raise exception 'supervisor role required' using errcode='42501'; end if;
 if char_length(trim(p_reason)) not between 5 and 500 then raise exception 'a reason is required' using errcode='22023'; end if;
 select * into t from public.tickets where id=p_ticket for update;
 if not found then raise exception 'ticket not found' using errcode='P0002'; end if;
 select case p_priority when 'P1' then 15 when 'P2' then 60 when 'P3' then 240 else 1440 end,
        case p_priority when 'P1' then 240 when 'P2' then 480 when 'P3' then 1440 else 4320 end into response_m,resolution_m;
 update public.tickets set priority=p_priority,priority_explanation=trim(p_reason),priority_score=case p_priority when 'P1' then 6 when 'P2' then 4 when 'P3' then 2 else 0 end,
 response_due_at=now()+make_interval(mins=>response_m),resolution_due_at=now()+make_interval(mins=>resolution_m),updated_at=now(),version=version+1 where id=p_ticket returning * into t;
 insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(p_ticket,auth.uid(),'PRIORITY_CHANGED',jsonb_build_object('priority',p_priority,'reason',trim(p_reason),'response_sla_minutes',response_m,'resolution_sla_minutes',resolution_m));
 return t;
end $$;
revoke all on function public.override_ticket_priority(uuid,public.ticket_priority,text) from public;
grant execute on function public.override_ticket_priority(uuid,public.ticket_priority,text) to authenticated;
