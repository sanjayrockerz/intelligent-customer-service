-- Phase 2 intelligence fields and knowledge base. Existing auth/RLS and data access remain in place.
alter table public.tickets
  drop constraint if exists tickets_classification_source_check;
alter table public.tickets add constraint tickets_classification_source_check
  check (classification_source in ('rules','provider'));
alter table public.tickets
  add column if not exists sentiment text not null default 'neutral' check (sentiment in ('positive','neutral','negative','distressed')),
  add column if not exists sentiment_reasons text[] not null default '{}',
  add column if not exists urgency text not null default 'low' check (urgency in ('low','normal','high','critical')),
  add column if not exists urgency_reasons text[] not null default '{}';
alter table public.ticket_events drop constraint if exists ticket_events_event_type_check;
alter table public.ticket_events add constraint ticket_events_event_type_check check (event_type in ('TICKET_CREATED','TICKET_CLASSIFIED','TICKET_SIGNALS_ANALYZED','PRIORITY_ASSIGNED','AGENT_ASSIGNED','AGENT_REASSIGNED','STATUS_CHANGED','PUBLIC_REPLY_ADDED','INTERNAL_NOTE_ADDED','TICKET_RESOLVED','TICKET_REOPENED','PRIORITY_CHANGED'));

create table if not exists public.knowledge_articles (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(title) between 3 and 180),
  body text not null check (char_length(body) between 20 and 12000),
  category public.ticket_category not null default 'general',
  tags text[] not null default '{}',
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (title, category)
);
alter table public.knowledge_articles enable row level security;
grant select,insert,update,delete on public.knowledge_articles to authenticated;
create policy knowledge_read_staff on public.knowledge_articles for select to authenticated using (published and public.current_role() in ('agent','supervisor'));
create policy knowledge_manage_supervisor on public.knowledge_articles for all to authenticated using (public.current_role()='supervisor') with check (public.current_role()='supervisor');
create index if not exists knowledge_articles_category_idx on public.knowledge_articles(category) where published;

insert into public.knowledge_articles(title,body,category,tags,published) values
('Payment and refund status','Review the payment status in your billing history. A completed refund can take several business days to appear, depending on the bank. If a duplicate charge remains after that period, share the charge dates and the last four digits of the payment method with support.','billing',array['refund','payment','duplicate charge','billing'],true),
('Troubleshooting app errors','Restart the app and check your network connection. If the error continues, note the exact message, when it began, and the device or browser you are using. Support can use those details to investigate.','technical',array['error','crash','bug','timeout'],true),
('Account access help','Use the password reset option on the sign-in page and check your inbox and spam folder for the verification email. If your account remains locked, contact support and include the email address on the account.','account',array['login','password','locked','verification'],true),
('Tracking an order','Open order history to view the latest tracking status. Carrier updates may take time after dispatch. If there has been no update beyond the estimated delivery date, contact support with your order reference.','delivery',array['tracking','shipment','package','order'],true)
on conflict (title, category) do nothing;

create or replace function public.create_ticket_intake_phase2(
  p_subject text,p_description text,p_category public.ticket_category,p_priority public.ticket_priority,
  p_classification text,p_signals text[],p_confidence numeric,p_score int,p_priority_explanation text,
  p_response_minutes int,p_resolution_minutes int,p_sentiment text,p_sentiment_reasons text[],p_urgency text,p_urgency_reasons text[]
) returns public.tickets language plpgsql security definer set search_path=public as $$
declare t public.tickets;
begin
  t := public.create_ticket_intake(p_subject,p_description,p_category,p_priority,p_classification,p_signals,p_confidence,p_score,p_priority_explanation,p_response_minutes,p_resolution_minutes);
  update public.tickets set sentiment=p_sentiment,sentiment_reasons=p_sentiment_reasons,urgency=p_urgency,urgency_reasons=p_urgency_reasons where id=t.id returning * into t;
  insert into public.ticket_events(ticket_id,actor_id,event_type,metadata) values(t.id,auth.uid(),'TICKET_SIGNALS_ANALYZED',jsonb_build_object('sentiment',p_sentiment,'sentiment_reasons',p_sentiment_reasons,'urgency',p_urgency,'urgency_reasons',p_urgency_reasons));
  return t;
end $$;
revoke all on function public.create_ticket_intake_phase2(text,text,public.ticket_category,public.ticket_priority,text,text[],numeric,int,text,int,int,text,text[],text,text[]) from public;
grant execute on function public.create_ticket_intake_phase2(text,text,public.ticket_category,public.ticket_priority,text,text[],numeric,int,text,int,int,text,text[],text,text[]) to authenticated;
