-- Staged tenant foundation. Existing rows remain organization_id NULL until an
-- operator maps each customer/profile to a verified organization in backfill 2.
create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  status text not null default 'active' check (status in ('active','suspended')),
  timezone text not null default 'UTC',
  created_at timestamptz not null default now()
);
create table public.organization_memberships (
  organization_id uuid not null references public.organizations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null check (role in ('owner','supervisor','agent','customer')),
  status text not null default 'invited' check (status in ('active','invited','suspended')),
  created_at timestamptz not null default now(),
  primary key (organization_id,user_id)
);

-- Nullable compatibility columns are intentional until an explicit backfill.
alter table public.tickets add column organization_id uuid references public.organizations(id);
alter table public.tickets add column channel text not null default 'WEB' check(channel in ('WEB','EMAIL','WHATSAPP'));
alter table public.ticket_messages add column organization_id uuid references public.organizations(id);
alter table public.ticket_messages add column channel text not null default 'WEB' check(channel in ('WEB','EMAIL','WHATSAPP'));
alter table public.ticket_events add column organization_id uuid references public.organizations(id);
alter table public.agents add column organization_id uuid references public.organizations(id);
alter table public.knowledge_articles add column organization_id uuid references public.organizations(id);
create index tickets_organization_status_created_idx on public.tickets(organization_id,status,created_at desc);
create index agents_organization_name_idx on public.agents(organization_id,display_name);
create index messages_organization_ticket_created_idx on public.ticket_messages(organization_id,ticket_id,created_at);
create index events_organization_created_idx on public.ticket_events(organization_id,created_at desc);
create index knowledge_organization_category_idx on public.knowledge_articles(organization_id,category) where published;

create table public.channel_connections (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  channel text not null check (channel in ('WEB','EMAIL','WHATSAPP')), provider text not null,
  status text not null default 'NOT_CONFIGURED' check (status in ('NOT_CONFIGURED','SIMULATION','LIVE_CONFIGURED','SUSPENDED')),
  external_account_id text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(organization_id,channel,external_account_id)
);
alter table public.tickets add column channel_connection_id uuid references public.channel_connections(id);
create table public.channel_identities (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  channel_connection_id uuid not null references public.channel_connections(id) on delete cascade,
  channel text not null check(channel in ('EMAIL','WHATSAPP','WEB')), external_identity_key text not null,
  display_hint text, created_at timestamptz not null default now(),
  unique(organization_id,channel_connection_id,external_identity_key)
);
create table public.inbound_provider_events (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  channel_connection_id uuid not null references public.channel_connections(id) on delete cascade,
  channel text not null check (channel in ('WEB','EMAIL','WHATSAPP')), provider_message_id text not null,
  conversation_id text, received_at timestamptz not null, processed_at timestamptz,
  unique(organization_id,channel_connection_id,provider_message_id)
);
create table public.delivery_jobs (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  ticket_id uuid not null references public.tickets(id) on delete cascade, message_id uuid not null references public.ticket_messages(id) on delete cascade,
  channel_connection_id uuid not null references public.channel_connections(id), status text not null default 'PENDING' check (status in ('PENDING','PROCESSING','SENT','RETRY_WAIT','FAILED')),
  attempt_count int not null default 0 check (attempt_count between 0 and 5), next_attempt_at timestamptz not null default now(),
  lease_expires_at timestamptz, processing_owner text, provider_message_id text, last_error_code text,
  approval_request_key text not null,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index delivery_jobs_claim_idx on public.delivery_jobs(status,next_attempt_at,created_at);
create unique index delivery_jobs_message_once_idx on public.delivery_jobs(organization_id,message_id);
create unique index delivery_jobs_approval_request_once_idx on public.delivery_jobs(organization_id,approval_request_key);
alter table public.ticket_messages add column delivery_status text not null default 'SENT' check(delivery_status in ('PENDING','SENT','FAILED'));
create or replace function public.claim_delivery_jobs(p_organization uuid,p_worker text,p_limit int default 10) returns setof public.delivery_jobs language plpgsql security definer set search_path=public as $$
begin
  if p_organization is null or char_length(trim(p_worker)) not between 1 and 100 then raise exception 'invalid delivery claim scope' using errcode='22023'; end if;
  update public.delivery_jobs set status='FAILED',last_error_code='RETRY_LIMIT',processing_owner=null,lease_expires_at=null,updated_at=now() where organization_id=p_organization and attempt_count>=5 and (status in ('PENDING','RETRY_WAIT') or (status='PROCESSING' and lease_expires_at<=now()));
  return query with picked as (
    select j.id from public.delivery_jobs j where j.organization_id=p_organization and j.attempt_count<5 and (
      (j.status in ('PENDING','RETRY_WAIT') and j.next_attempt_at<=now()) or (j.status='PROCESSING' and j.lease_expires_at<now())
    ) order by j.next_attempt_at,j.created_at limit least(greatest(coalesce(p_limit,1),1),50) for update skip locked
  ) update public.delivery_jobs j set status='PROCESSING',attempt_count=j.attempt_count+1,processing_owner=p_worker,lease_expires_at=now()+interval '2 minutes',updated_at=now() from picked where j.id=picked.id returning j.*;
end $$;
create or replace function public.finish_delivery_job(p_organization uuid,p_job uuid,p_worker text,p_outcome text,p_provider_message_id text default null,p_error_code text default null) returns public.delivery_jobs language plpgsql security definer set search_path=public as $$
declare result public.delivery_jobs;
begin
  if p_outcome not in ('SENT','RETRY_WAIT','FAILED') or (p_outcome='SENT' and nullif(p_provider_message_id,'') is null) then raise exception 'invalid delivery result' using errcode='22023'; end if;
  update public.delivery_jobs set status=p_outcome,provider_message_id=case when p_outcome='SENT' then p_provider_message_id else provider_message_id end,
    last_error_code=case when p_outcome='SENT' then null when p_error_code ~ '^[A-Z0-9_]+$' then left(p_error_code,80) else 'PROVIDER_ERROR' end,
    next_attempt_at=case when p_outcome='RETRY_WAIT' then now()+make_interval(mins=>least(60,power(2,greatest(attempt_count-1,0))::int)) else next_attempt_at end,
    processing_owner=null,lease_expires_at=null,updated_at=now()
  where id=p_job and organization_id=p_organization and status='PROCESSING' and processing_owner=p_worker and lease_expires_at>now() and (p_outcome<>'RETRY_WAIT' or attempt_count<5)
  returning * into result;
  if not found then raise exception 'delivery lease expired or ownership changed' using errcode='40001'; end if;
  if p_outcome in ('SENT','FAILED') then
    update public.ticket_messages set delivery_status=p_outcome where id=result.message_id and organization_id=p_organization and delivery_status='PENDING';
  end if;
  if p_outcome='SENT' then
    update public.tickets set first_response_at=coalesce(first_response_at,now()),updated_at=now(),version=version+1 where id=result.ticket_id and organization_id=p_organization;
    insert into public.ticket_events(organization_id,ticket_id,actor_id,event_type,metadata) values(p_organization,result.ticket_id,null,'PUBLIC_REPLY_ADDED',jsonb_build_object('delivery_job_id',result.id,'channel_connection_id',result.channel_connection_id,'provider_message_id',result.provider_message_id));
  end if;
  return result;
end $$;
revoke all on function public.claim_delivery_jobs(uuid,text,int) from public,authenticated;
revoke all on function public.finish_delivery_job(uuid,uuid,text,text,text,text) from public,authenticated;
grant execute on function public.claim_delivery_jobs(uuid,text,int) to service_role;
grant execute on function public.finish_delivery_job(uuid,uuid,text,text,text,text) to service_role;
create or replace function public.approve_ticket_reply_with_delivery(p_organization uuid,p_ticket uuid,p_connection uuid,p_body text,p_approval_key text) returns public.delivery_jobs language plpgsql security definer set search_path=public as $$
declare t public.tickets; c public.channel_connections; existing public.delivery_jobs; message_row public.ticket_messages; result public.delivery_jobs;
begin
  if auth.uid() is null or p_organization is null or p_organization<>public.active_organization_id() or char_length(trim(p_body)) not between 1 and 12000 or char_length(p_approval_key) not between 8 and 120 then raise exception 'invalid approval scope or message' using errcode='22023'; end if;
  if not public.has_organization_role(p_organization,array['owner','supervisor']) and not exists(select 1 from public.agents a join public.organization_memberships m on m.organization_id=a.organization_id and m.user_id=auth.uid() and m.role='agent' and m.status='active' where a.id=(select assigned_agent_id from public.tickets where id=p_ticket and organization_id=p_organization) and a.profile_id=auth.uid() and a.organization_id=p_organization) then raise exception 'staff approval required' using errcode='42501'; end if;
  select * into existing from public.delivery_jobs where organization_id=p_organization and approval_request_key=p_approval_key;
  if found then return existing; end if;
  select * into t from public.tickets where id=p_ticket and organization_id=p_organization and status<>'CLOSED' for update;
  if not found then raise exception 'ticket not found' using errcode='P0002'; end if;
  select * into c from public.channel_connections where id=p_connection and organization_id=p_organization and channel=t.channel;
  if not found or c.status not in ('SIMULATION','LIVE_CONFIGURED') then raise exception 'channel connection unavailable' using errcode='22023'; end if;
  insert into public.ticket_messages(organization_id,ticket_id,author_id,body,message_type,delivery_status) values(p_organization,p_ticket,auth.uid(),trim(p_body),'agent','PENDING') returning * into message_row;
  insert into public.delivery_jobs(organization_id,ticket_id,message_id,channel_connection_id,approval_request_key,status,attempt_count,next_attempt_at)
    values(p_organization,p_ticket,message_row.id,p_connection,p_approval_key,'PENDING',0,now()) returning * into result;
  return result;
end $$;
revoke all on function public.approve_ticket_reply_with_delivery(uuid,uuid,uuid,text,text) from public;
revoke execute on function public.approve_ticket_reply_with_delivery(uuid,uuid,uuid,text,text) from authenticated;
create table public.workflow_runs (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  ticket_id uuid not null references public.tickets(id) on delete cascade, workflow_version text not null,
  current_stage text not null, status text not null check (status in ('RUNNING','COMPLETED','RETRY_PENDING','FAILED','REQUIRES_REVIEW')),
  attempt_count int not null default 1 check (attempt_count between 1 and 5), stage_outcomes jsonb not null default '[]',
  safe_error_code text, started_at timestamptz not null default now(), completed_at timestamptz
);
create index workflow_runs_org_recent_idx on public.workflow_runs(organization_id,started_at desc);
create table public.organization_sla_policies (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  policy_version int not null default 1, priority public.ticket_priority not null,
  response_minutes int not null check(response_minutes between 1 and 100800), resolution_minutes int not null check(resolution_minutes between 1 and 100800),
  warning_minutes int not null default 60 check(warning_minutes between 1 and 10080), enabled boolean not null default true,
  unique(organization_id,policy_version,priority)
);
create table public.sla_evaluations (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  ticket_id uuid not null references public.tickets(id) on delete cascade, policy_version int not null,
  sla_type text not null check (sla_type in ('FIRST_RESPONSE','RESOLUTION')), escalation_state text not null check (escalation_state in ('WARNING','BREACHED','CLEARED')),
  lifecycle_version int not null default 1, evaluated_at timestamptz not null default now(),
  unique(ticket_id,sla_type,policy_version,escalation_state,lifecycle_version)
);
create table public.volume_forecasts (
  id uuid primary key default gen_random_uuid(), organization_id uuid not null references public.organizations(id) on delete cascade,
  method text not null, horizon_days int not null check(horizon_days in (7,14)), timezone text not null,
  category public.ticket_category, channel text check(channel is null or channel in ('WEB','EMAIL','WHATSAPP')),
  history_start date not null, history_end date not null, points jsonb not null, evaluation jsonb,
  generated_at timestamptz not null default now()
);
create table public.organization_audit_events (
  id bigint generated always as identity primary key, organization_id uuid not null references public.organizations(id) on delete cascade,
  actor_id uuid references public.profiles(id), operation text not null, resource_type text not null, resource_id text,
  request_id text, safe_metadata jsonb not null default '{}', created_at timestamptz not null default now()
);

create or replace function public.active_organization_id() returns uuid language plpgsql stable security definer set search_path=public as $$
declare claim text; org uuid;
begin
  claim := nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'active_organization_id';
  if claim is null then return null; end if;
  org := claim::uuid;
  if exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id where m.organization_id=org and m.user_id=auth.uid() and m.status='active' and o.status='active') then return org; end if;
  return null;
exception when others then return null;
end $$;
create or replace function public.has_organization_role(p_org uuid,p_roles text[]) returns boolean language sql stable security definer set search_path=public as $$
  select exists(select 1 from public.organization_memberships m join public.organizations o on o.id=m.organization_id where m.organization_id=p_org and m.user_id=auth.uid() and m.status='active' and o.status='active' and m.role=any(p_roles))
$$;
revoke all on function public.has_organization_role(uuid,text[]) from public;
grant execute on function public.has_organization_role(uuid,text[]) to authenticated;
create or replace function public.create_organization(p_name text,p_slug text,p_timezone text default 'UTC') returns public.organizations language plpgsql security definer set search_path=public as $$
declare created public.organizations;
begin
  if auth.uid() is null or public.current_role() is null then raise exception 'authenticated profile required' using errcode='42501'; end if;
  if char_length(trim(p_name)) not between 2 and 120 or p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then raise exception 'invalid organization' using errcode='22023'; end if;
  insert into public.organizations(name,slug,timezone) values(trim(p_name),p_slug,coalesce(nullif(trim(p_timezone),''),'UTC')) returning * into created;
  insert into public.organization_memberships(organization_id,user_id,role,status) values(created.id,auth.uid(),'owner','active');
  return created;
end $$;
revoke all on function public.create_organization(text,text,text) from public;
grant execute on function public.create_organization(text,text,text) to authenticated;

alter table public.organizations enable row level security;
alter table public.organization_memberships enable row level security;
alter table public.channel_connections enable row level security;
alter table public.inbound_provider_events enable row level security;
alter table public.channel_identities enable row level security;
alter table public.delivery_jobs enable row level security;
alter table public.workflow_runs enable row level security;
alter table public.organization_sla_policies enable row level security;
alter table public.sla_evaluations enable row level security;
alter table public.volume_forecasts enable row level security;
alter table public.organization_audit_events enable row level security;
grant select on public.organizations,public.organization_memberships,public.channel_connections,public.channel_identities,public.workflow_runs,public.organization_sla_policies,public.sla_evaluations,public.volume_forecasts,public.organization_audit_events to authenticated;
grant insert,update,delete on public.organizations,public.organization_memberships,public.channel_connections,public.organization_sla_policies to authenticated;
grant select,insert,update on public.inbound_provider_events,public.delivery_jobs,public.workflow_runs,public.sla_evaluations,public.volume_forecasts,public.organization_audit_events to authenticated;
create policy organizations_member_read on public.organizations for select to authenticated using (id=public.active_organization_id());
create policy organizations_owner_update on public.organizations for update to authenticated using (id=public.active_organization_id() and public.has_organization_role(id,array['owner'])) with check (id=public.active_organization_id() and public.has_organization_role(id,array['owner']));
create policy membership_tenant_read on public.organization_memberships for select to authenticated using (organization_id=public.active_organization_id());
create policy membership_owner_manage on public.organization_memberships for all to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner'])) with check (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner']));
create policy channel_connections_staff_read on public.channel_connections for select to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor','agent']));
create policy channel_connections_supervisor_manage on public.channel_connections for all to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor'])) with check (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor']));
create policy channel_identities_staff_read on public.channel_identities for select to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor','agent']));
create policy workflow_runs_staff_read on public.workflow_runs for select to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor','agent']));
create policy delivery_jobs_staff_read on public.delivery_jobs for select to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor','agent']));
create policy sla_policy_staff_read on public.organization_sla_policies for select to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor','agent']));
create policy forecast_staff_read on public.volume_forecasts for select to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor','agent']));
create policy audit_staff_read on public.organization_audit_events for select to authenticated using (organization_id=public.active_organization_id() and public.has_organization_role(organization_id,array['owner','supervisor','agent']));
comment on column public.tickets.organization_id is 'Nullable until the documented legacy ownership backfill is complete; do not enable tenant cutover while any core row is null.';
comment on table public.delivery_jobs is 'Transactional outbox. Scheduled execution is external and not created by this migration.';
comment on function public.approve_ticket_reply_with_delivery(uuid,uuid,uuid,text,text) is 'Prepared transactional RPC. Grant to authenticated users only after the reviewed legacy tenant backfill and RLS enforcement migration.';
