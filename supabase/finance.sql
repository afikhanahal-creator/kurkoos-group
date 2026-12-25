-- ============================================================
-- KURKOOS FINANCE AI — schema v2 (2026-11-08; safe to re-run)
-- The internal system at /admin/finance: invoices and receipts collected from the connected
-- mailboxes (Gmail, Outlook), uploads and the phone camera, read by Claude, validated, assigned to
-- a company and a project, reviewed and approved by people, and exported to the accountant.
--
-- Access is enforced HERE, in the database (RLS), not only in the screens:
--   admin            everything, users, mailboxes, integrations, automations
--   finance_manager  documents, review, approval, reports, exports, suppliers, projects, rules
--   employee         uploads, connects mailboxes, sees only the documents they brought in
--   accountant       read-only: approved/exported documents, reports, export history
-- A member can be limited to some of the group's companies (fin_members.business_ids).
--
-- Members other than admin are "finance-only": the restrictive policies at the end stop them from
-- writing (or reading private) website content, because the website admin trusts every signed-in user.
--
-- Secrets (OAuth tokens, accounting API keys) live in tables with RLS and no policy: server only.
-- Files live in the private bucket finance-docs; a file is readable only by whoever can read its document.
-- Storage quota: the free plan's 1 GB is shared by the whole organization (CLAUDE.md); the server
-- stops importing at 75% (public.storage_usage()).
-- ============================================================

-- ---------- companies, projects, people ----------
create table if not exists public.fin_businesses (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  vat_id text,                       -- ע.מ / ח.פ for VAT
  reg_number text,                   -- registration number, when different
  accountant_email text,
  export_settings jsonb default '{}'::jsonb,   -- { format, destination, integration_id }
  color text default '#105572',
  sort int default 0,
  created_at timestamptz default now()
);
alter table public.fin_businesses add column if not exists reg_number text;
alter table public.fin_businesses add column if not exists export_settings jsonb default '{}'::jsonb;

create table if not exists public.fin_members (
  user_id uuid primary key,
  email text not null,
  full_name text,
  role text not null default 'employee' check (role in ('admin', 'finance_manager', 'employee', 'accountant')),
  business_ids uuid[],               -- null = every company
  active boolean not null default true,
  invited_by uuid,
  created_at timestamptz default now(),
  last_seen_at timestamptz
);
create unique index if not exists fin_members_email_uq on public.fin_members (lower(email));

create table if not exists public.fin_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text,
  business_id uuid references public.fin_businesses(id) on delete set null,
  location text,
  status text not null default 'active' check (status in ('planning', 'active', 'on_hold', 'done')),
  assigned uuid[] default '{}',      -- fin_members.user_id
  keywords text[] default '{}',      -- words that point a document at this project (street, project name)
  notes text,
  created_at timestamptz default now()
);
create unique index if not exists fin_projects_code_uq on public.fin_projects (lower(code)) where code is not null and code <> '';

create table if not exists public.fin_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  vat_deductible_pct numeric default 100,
  sort int default 0
);

create table if not exists public.fin_suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  vat_id text,
  email_domain text,
  default_category text,
  default_business_id uuid references public.fin_businesses(id) on delete set null,
  default_project_id uuid references public.fin_projects(id) on delete set null,
  notes text,
  created_at timestamptz default now()
);
alter table public.fin_suppliers add column if not exists default_project_id uuid references public.fin_projects(id) on delete set null;
create unique index if not exists fin_suppliers_vat_uq on public.fin_suppliers (vat_id) where vat_id is not null and vat_id <> '';

-- ---------- mailboxes ----------
create table if not exists public.fin_mailboxes (
  id uuid primary key default gen_random_uuid(),
  provider text not null default 'gmail' check (provider in ('gmail', 'outlook', 'imap')),
  email text not null,
  business_id uuid references public.fin_businesses(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'paused', 'error', 'revoked')),
  query text,                        -- extra search terms
  days_back int default 90,          -- first scan window
  last_sync_at timestamptz,          -- last COMPLETE scan (the next one starts from here)
  last_success_at timestamptz,
  last_scan_at timestamptz,          -- last attempt, complete or not
  last_error text,
  docs_found int default 0,
  errors_count int default 0,
  connected_by uuid,
  created_at timestamptz default now(),
  unique (provider, email)
);
alter table public.fin_mailboxes add column if not exists days_back int default 90;
alter table public.fin_mailboxes add column if not exists last_success_at timestamptz;
alter table public.fin_mailboxes add column if not exists last_scan_at timestamptz;
alter table public.fin_mailboxes add column if not exists errors_count int default 0;

create table if not exists public.fin_mailbox_secrets (
  mailbox_id uuid primary key references public.fin_mailboxes(id) on delete cascade,
  refresh_token text not null,
  access_token text,
  expires_at timestamptz,
  updated_at timestamptz default now()
);

create table if not exists public.fin_mail_seen (
  mailbox_id uuid references public.fin_mailboxes(id) on delete cascade,
  message_id text not null,
  seen_at timestamptz default now(),
  primary key (mailbox_id, message_id)
);

-- ---------- documents ----------
create table if not exists public.fin_documents (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.fin_businesses(id) on delete set null,
  project_id uuid references public.fin_projects(id) on delete set null,
  supplier_id uuid references public.fin_suppliers(id) on delete set null,
  supplier_name text,
  supplier_vat_id text,
  doc_type text default 'invoice',
  doc_number text,
  issue_date date,
  due_date date,
  payment_date date,
  accounting_period text,            -- YYYY-MM
  currency text default 'ILS',
  amount_before_vat numeric(14, 2),
  vat_amount numeric(14, 2),
  total_amount numeric(14, 2),
  category text,
  description text,
  payment_method text,
  paid boolean default false,
  status text not null default 'processing',
  source text not null default 'upload',
  mailbox_id uuid references public.fin_mailboxes(id) on delete set null,
  email_message_id text,
  email_subject text,
  email_from text,
  email_date timestamptz,
  file_path text,
  file_name text,
  file_mime text,
  file_size int,
  file_hash text,
  extraction jsonb,                  -- Claude's raw answer, never edited
  field_confidence jsonb,            -- { supplier_name: 0.98, total_amount: 0.91, ... }
  confidence numeric,                -- the lowest key-field confidence
  issues jsonb default '[]'::jsonb,  -- [{ code, level: error|warn|info, field, message }]
  suggestions jsonb default '{}'::jsonb,  -- { business_id: {value, source, reason}, project_id: ..., category: ... }
  attempts int default 0,
  processed_at timestamptz,
  approved_by uuid,
  approved_at timestamptz,
  exported_at timestamptz,
  export_id uuid,
  sent_at timestamptz,
  notes text,
  created_by uuid,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);
alter table public.fin_documents add column if not exists project_id uuid references public.fin_projects(id) on delete set null;
alter table public.fin_documents add column if not exists payment_date date;
alter table public.fin_documents add column if not exists accounting_period text;
alter table public.fin_documents add column if not exists field_confidence jsonb;
alter table public.fin_documents add column if not exists issues jsonb default '[]'::jsonb;
alter table public.fin_documents add column if not exists suggestions jsonb default '{}'::jsonb;
alter table public.fin_documents add column if not exists attempts int default 0;
alter table public.fin_documents add column if not exists processed_at timestamptz;
alter table public.fin_documents add column if not exists approved_by uuid;
alter table public.fin_documents add column if not exists approved_at timestamptz;
alter table public.fin_documents add column if not exists exported_at timestamptz;
alter table public.fin_documents add column if not exists export_id uuid;
alter table public.fin_documents drop constraint if exists fin_documents_doc_type_check;
alter table public.fin_documents add constraint fin_documents_doc_type_check check (doc_type in ('invoice', 'receipt', 'invoice_receipt', 'credit', 'supplier_bill', 'payment_confirmation', 'proforma', 'quote', 'other'));
alter table public.fin_documents drop constraint if exists fin_documents_status_check;
alter table public.fin_documents add constraint fin_documents_status_check check (status in ('processing', 'review', 'approved', 'sent', 'rejected', 'duplicate', 'failed', 'archived'));
alter table public.fin_documents drop constraint if exists fin_documents_source_check;
alter table public.fin_documents add constraint fin_documents_source_check check (source in ('gmail', 'outlook', 'upload', 'camera', 'forward', 'whatsapp'));
create unique index if not exists fin_documents_hash_uq on public.fin_documents (file_hash) where file_hash is not null;
create index if not exists fin_documents_issue_idx on public.fin_documents (issue_date desc);
create index if not exists fin_documents_status_idx on public.fin_documents (status);
create index if not exists fin_documents_supplier_idx on public.fin_documents (supplier_id);
create index if not exists fin_documents_project_idx on public.fin_documents (project_id);
create index if not exists fin_documents_path_idx on public.fin_documents (file_path);

-- ---------- rules, automations, agents ----------
create table if not exists public.fin_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null check (kind in ('supplier_category', 'supplier_company', 'supplier_project', 'keyword_project', 'sender_company', 'amount_flag')),
  match jsonb not null default '{}'::jsonb,   -- { supplier_id } | { keyword } | { sender } | { min_amount }
  action jsonb not null default '{}'::jsonb,  -- { category } | { business_id } | { project_id } | { level }
  enabled boolean not null default true,
  priority int default 100,
  hits int default 0,
  last_hit_at timestamptz,
  created_by uuid,
  created_at timestamptz default now()
);

create table if not exists public.fin_automations (
  key text primary key,
  name text not null,
  description text,
  enabled boolean not null default true,
  frequency text not null default 'daily' check (frequency in ('daily', 'weekly', 'monthly', 'on_event')),
  config jsonb default '{}'::jsonb,
  last_run_at timestamptz,
  last_status text,                  -- ok | error | skipped
  last_error text,
  next_run_at timestamptz,
  updated_at timestamptz default now()
);

create table if not exists public.fin_agent_runs (
  id uuid primary key default gen_random_uuid(),
  agent text not null check (agent in ('scanner', 'collector', 'ocr', 'validation', 'classification', 'export', 'summary')),
  trigger text default 'manual',     -- manual | cron | upload | retry
  started_at timestamptz default now(),
  finished_at timestamptz,
  status text default 'running' check (status in ('running', 'ok', 'partial', 'error')),
  processed int default 0,
  errors int default 0,
  details jsonb default '{}'::jsonb
);
create index if not exists fin_agent_runs_agent_idx on public.fin_agent_runs (agent, started_at desc);

create table if not exists public.fin_sync_runs (
  id uuid primary key default gen_random_uuid(),
  mailbox_id uuid references public.fin_mailboxes(id) on delete cascade,
  trigger text default 'manual',
  attempt int default 1,
  started_at timestamptz default now(),
  finished_at timestamptz,
  scanned int default 0,
  imported int default 0,
  skipped int default 0,
  error text
);
alter table public.fin_sync_runs add column if not exists trigger text default 'manual';
alter table public.fin_sync_runs add column if not exists attempt int default 1;

create table if not exists public.fin_summaries (
  day date primary key,
  data jsonb not null,
  sent_to text[],
  created_at timestamptz default now()
);

-- ---------- exports and accounting integrations ----------
create table if not exists public.fin_integrations (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('file', 'icount', 'morning', 'hashavshevet', 'rivhit', 'priority')),
  name text not null,
  business_id uuid references public.fin_businesses(id) on delete cascade,
  enabled boolean not null default false,
  config jsonb default '{}'::jsonb,  -- non-secret settings only
  status text default 'not_configured',
  last_sync_at timestamptz,
  last_error text,
  created_at timestamptz default now()
);
create table if not exists public.fin_integration_secrets (
  integration_id uuid primary key references public.fin_integrations(id) on delete cascade,
  secret jsonb not null,
  updated_at timestamptz default now()
);

create table if not exists public.fin_exports (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.fin_businesses(id) on delete set null,
  period text,
  format text not null,              -- zip | csv | excel | pdf | api
  destination text not null,         -- download | email | integration name
  integration_id uuid references public.fin_integrations(id) on delete set null,
  document_ids uuid[] not null,
  doc_count int not null,
  total numeric(14, 2),
  vat_total numeric(14, 2),
  status text not null default 'done' check (status in ('done', 'pending', 'failed')),
  error text,
  user_id uuid,
  user_email text,
  created_at timestamptz default now()
);

-- ---------- audit log ----------
create table if not exists public.fin_audit (
  id bigint generated always as identity primary key,
  entity text not null,              -- document | member | rule | export | mailbox | automation ...
  entity_id text,
  action text not null,              -- created | updated | approved | rejected | exported | deleted | ...
  changes jsonb,
  user_id uuid,
  user_email text,
  at timestamptz default now()
);
create index if not exists fin_audit_entity_idx on public.fin_audit (entity, entity_id, at desc);

-- ============================================================
-- role helpers
-- ============================================================
create or replace function public.fin_role() returns text
language sql stable security definer set search_path = '' as $$
  select role from public.fin_members where user_id = auth.uid() and active
$$;

create or replace function public.fin_has_role(roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select role = any(roles) from public.fin_members where user_id = auth.uid() and active), false)
$$;

create or replace function public.fin_business_ok(bid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select business_ids is null or bid = any(business_ids) or (bid is null and role in ('admin', 'finance_manager'))
                   from public.fin_members where user_id = auth.uid() and active), false)
$$;

-- finance-only members (everyone except admin) are kept away from the website admin
create or replace function public.fin_is_external() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fin_members where user_id = auth.uid() and role <> 'admin')
$$;

-- the very first person to open the system becomes its admin; after that only invitations add people
create or replace function public.fin_claim_admin() returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); mail text;
begin
  if uid is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.fin_members) then
    return (select role from public.fin_members where user_id = uid and active);
  end if;
  select email into mail from auth.users where id = uid;
  insert into public.fin_members (user_id, email, role) values (uid, coalesce(mail, ''), 'admin');
  insert into public.fin_audit (entity, entity_id, action, user_id, user_email) values ('member', uid::text, 'claimed_admin', uid, mail);
  return 'admin';
end $$;

create or replace function public.fin_me() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'role', (select role from public.fin_members where user_id = auth.uid() and active),
    'business_ids', (select business_ids from public.fin_members where user_id = auth.uid() and active),
    'has_members', exists (select 1 from public.fin_members)
  )
$$;

-- ============================================================
-- documents: guard rails + audit trail
-- ============================================================
create or replace function public.fin_documents_guard() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r text := public.fin_role();
  money_cols text[] := array['supplier_name', 'supplier_vat_id', 'doc_type', 'doc_number', 'issue_date', 'currency', 'amount_before_vat', 'vat_amount', 'total_amount', 'business_id', 'project_id', 'category', 'category_id'];
  c text;
  changed boolean := false;
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    foreach c in array money_cols loop
      if (to_jsonb(new) -> c) is distinct from (to_jsonb(old) -> c) then changed := true; end if;
    end loop;
    -- an approved or exported record never changes silently: the AI (no user) may not touch it,
    -- and a person who edits its money fields sends it back to review
    if old.status in ('approved', 'sent') and changed then
      if uid is null then raise exception 'approved document % cannot be changed automatically', old.id; end if;
      if new.status = old.status then
        new.status := 'review'; new.approved_by := null; new.approved_at := null;
      end if;
    end if;
    -- back in review: every signature is cleared, the next approval starts over
    if new.status = 'review' and old.status in ('approved', 'sent') then
      new.approved_by := null; new.approved_at := null; new.first_approved_by := null; new.first_approved_at := null;
    end if;
    if new.status in ('approved', 'sent') and old.status not in ('approved', 'sent') then
      if uid is not null and coalesce(r, '') not in ('admin', 'finance_manager') then
        raise exception 'only an admin or a finance manager can approve';
      end if;
      if new.status = 'sent' and old.status <> 'approved' then raise exception 'only approved documents can be exported'; end if;
      if new.status = 'approved' then new.approved_by := uid; new.approved_at := now(); end if;
    end if;
    if new.accounting_period is null or new.issue_date is distinct from old.issue_date then
      new.accounting_period := to_char(coalesce(new.issue_date, new.created_at::date), 'YYYY-MM');
    end if;
  else
    new.accounting_period := coalesce(new.accounting_period, to_char(coalesce(new.issue_date, now()::date), 'YYYY-MM'));
    if uid is not null then new.created_by := coalesce(new.created_by, uid); end if;
    if new.status in ('approved', 'sent') then new.status := 'review'; end if;   -- nothing is born approved
  end if;
  return new;
end $$;
drop trigger if exists fin_documents_touch on public.fin_documents;
drop trigger if exists fin_documents_guard on public.fin_documents;
create trigger fin_documents_guard before insert or update on public.fin_documents for each row execute function public.fin_documents_guard();

create or replace function public.fin_documents_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mail text;
  diff jsonb := '{}'::jsonb;
  k text;
  skip text[] := array['updated_at', 'extraction', 'field_confidence', 'issues', 'suggestions', 'attempts', 'processed_at', 'confidence', 'approved_at', 'approved_by'];
  act text;
begin
  if uid is not null then select email into mail from public.fin_members where user_id = uid; end if;
  if tg_op = 'INSERT' then
    insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
    values ('document', new.id::text, 'created', jsonb_build_object('source', new.source, 'file_name', new.file_name), uid, coalesce(mail, case when uid is null then 'agent' end));
    return new;
  end if;
  if tg_op = 'DELETE' then
    insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
    values ('document', old.id::text, 'deleted', jsonb_build_object('supplier_name', old.supplier_name, 'total_amount', old.total_amount, 'file_name', old.file_name), uid, coalesce(mail, 'agent'));
    return old;
  end if;
  for k in select jsonb_object_keys(to_jsonb(new)) loop
    if k = any(skip) then continue; end if;
    if (to_jsonb(new) -> k) is distinct from (to_jsonb(old) -> k) then
      diff := diff || jsonb_build_object(k, jsonb_build_object('from', to_jsonb(old) -> k, 'to', to_jsonb(new) -> k));
    end if;
  end loop;
  if diff = '{}'::jsonb and new.extraction is not distinct from old.extraction then return new; end if;
  act := case
    when new.status is distinct from old.status and new.status = 'approved' then 'approved'
    when new.status is distinct from old.status and new.status = 'rejected' then 'rejected'
    when new.status is distinct from old.status and new.status = 'sent' then 'exported'
    when new.status is distinct from old.status and new.status = 'duplicate' then 'marked_duplicate'
    when new.extraction is distinct from old.extraction then 'ai_processed'
    else 'updated' end;
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
  values ('document', new.id::text, act, diff, uid, coalesce(mail, case when uid is null then 'agent' end));
  return new;
end $$;
drop trigger if exists fin_documents_audit on public.fin_documents;
create trigger fin_documents_audit after insert or update or delete on public.fin_documents for each row execute function public.fin_documents_audit();

-- ============================================================
-- export: the only way a document becomes "sent". Checks the role, that every document is
-- approved, and that none was exported before (unless a re-export is asked for explicitly).
-- ============================================================
create or replace function public.fin_record_export(
  p_ids uuid[], p_business_id uuid, p_period text, p_format text, p_destination text,
  p_integration_id uuid default null, p_allow_reexport boolean default false
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  mail text;
  bad int;
  again int;
  eid uuid;
  t numeric; v numeric;
begin
  if not public.fin_has_role(array['admin', 'finance_manager']) then raise exception 'only an admin or a finance manager can export'; end if;
  if coalesce(array_length(p_ids, 1), 0) = 0 then raise exception 'no documents selected'; end if;
  select count(*) into bad from public.fin_documents where id = any(p_ids) and (status not in ('approved', 'sent') or not public.fin_business_ok(business_id));
  if bad > 0 then raise exception '% documents are not approved, export stopped', bad; end if;
  select count(*) into again from public.fin_documents where id = any(p_ids) and exported_at is not null;
  if again > 0 and not p_allow_reexport then raise exception 'ALREADY_EXPORTED:%', again; end if;
  select email into mail from public.fin_members where user_id = uid;
  select coalesce(sum(case when doc_type = 'credit' then -total_amount else total_amount end), 0),
         coalesce(sum(case when doc_type = 'credit' then -vat_amount else vat_amount end), 0)
    into t, v from public.fin_documents where id = any(p_ids);
  insert into public.fin_exports (business_id, period, format, destination, integration_id, document_ids, doc_count, total, vat_total, user_id, user_email)
  values (p_business_id, p_period, p_format, p_destination, p_integration_id, p_ids, array_length(p_ids, 1), t, v, uid, mail)
  returning id into eid;
  update public.fin_documents set status = 'sent', exported_at = now(), sent_at = now(), export_id = eid where id = any(p_ids);
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
  values ('export', eid::text, 'exported', jsonb_build_object('count', array_length(p_ids, 1), 'format', p_format, 'destination', p_destination, 'period', p_period, 'reexport', again > 0), uid, mail);
  insert into public.fin_agent_runs (agent, trigger, finished_at, status, processed, details)
  values ('export', 'manual', now(), 'ok', array_length(p_ids, 1), jsonb_build_object('export_id', eid, 'format', p_format, 'destination', p_destination));
  return eid;
end $$;

-- ============================================================
-- RLS
-- ============================================================
alter table public.fin_businesses enable row level security;
alter table public.fin_members enable row level security;
alter table public.fin_projects enable row level security;
alter table public.fin_categories enable row level security;
alter table public.fin_suppliers enable row level security;
alter table public.fin_mailboxes enable row level security;
alter table public.fin_mailbox_secrets enable row level security;
alter table public.fin_mail_seen enable row level security;
alter table public.fin_documents enable row level security;
alter table public.fin_rules enable row level security;
alter table public.fin_automations enable row level security;
alter table public.fin_agent_runs enable row level security;
alter table public.fin_sync_runs enable row level security;
alter table public.fin_summaries enable row level security;
alter table public.fin_integrations enable row level security;
alter table public.fin_integration_secrets enable row level security;
alter table public.fin_exports enable row level security;
alter table public.fin_audit enable row level security;

-- drop every earlier policy on the finance tables, then create the role-based ones
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename like 'fin\_%' loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
revoke all on public.fin_mailbox_secrets, public.fin_integration_secrets, public.fin_mail_seen from anon, authenticated;
revoke all on public.fin_businesses, public.fin_members, public.fin_projects, public.fin_categories, public.fin_suppliers, public.fin_mailboxes,
  public.fin_documents, public.fin_rules, public.fin_automations, public.fin_agent_runs, public.fin_sync_runs, public.fin_summaries,
  public.fin_integrations, public.fin_exports, public.fin_audit from anon;
grant select, insert, update, delete on public.fin_businesses, public.fin_members, public.fin_projects, public.fin_categories, public.fin_suppliers,
  public.fin_mailboxes, public.fin_documents, public.fin_rules, public.fin_automations, public.fin_agent_runs, public.fin_sync_runs,
  public.fin_summaries, public.fin_integrations, public.fin_exports to authenticated;
grant select on public.fin_audit to authenticated;

-- companies: every member sees the companies they work with; admins edit
create policy "fin_businesses read" on public.fin_businesses for select to authenticated using (public.fin_business_ok(id));
create policy "fin_businesses write" on public.fin_businesses for all to authenticated using (public.fin_has_role(array['admin'])) with check (public.fin_has_role(array['admin']));

-- members: you see yourself; admins see and manage everyone
create policy "fin_members read" on public.fin_members for select to authenticated using (user_id = auth.uid() or public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_members write" on public.fin_members for all to authenticated using (public.fin_has_role(array['admin'])) with check (public.fin_has_role(array['admin']));

-- reference data: members read; finance staff edit (categories: admin)
create policy "fin_projects read" on public.fin_projects for select to authenticated using (public.fin_role() is not null and public.fin_business_ok(business_id));
create policy "fin_projects write" on public.fin_projects for all to authenticated using (public.fin_has_role(array['admin', 'finance_manager'])) with check (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_categories read" on public.fin_categories for select to authenticated using (public.fin_role() is not null);
create policy "fin_categories write" on public.fin_categories for all to authenticated using (public.fin_has_role(array['admin', 'finance_manager'])) with check (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_suppliers read" on public.fin_suppliers for select to authenticated using (public.fin_role() is not null);
create policy "fin_suppliers write" on public.fin_suppliers for all to authenticated using (public.fin_has_role(array['admin', 'finance_manager'])) with check (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_rules read" on public.fin_rules for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_rules write" on public.fin_rules for all to authenticated using (public.fin_has_role(array['admin', 'finance_manager'])) with check (public.fin_has_role(array['admin', 'finance_manager']));

-- mailboxes: admins and finance managers see all; an employee sees the ones they connected
create policy "fin_mailboxes read" on public.fin_mailboxes for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or (public.fin_has_role(array['employee']) and connected_by = auth.uid()));
create policy "fin_mailboxes write" on public.fin_mailboxes for update to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or connected_by = auth.uid()) with check (public.fin_has_role(array['admin', 'finance_manager']) or connected_by = auth.uid());
create policy "fin_mailboxes delete" on public.fin_mailboxes for delete to authenticated using (public.fin_has_role(array['admin']));

-- documents
create policy "fin_documents read" on public.fin_documents for select to authenticated using (
  (public.fin_has_role(array['admin', 'finance_manager']) and public.fin_business_ok(business_id))
  or (public.fin_has_role(array['accountant']) and status in ('approved', 'sent') and public.fin_business_ok(business_id))
  or (public.fin_has_role(array['employee']) and (created_by = auth.uid() or mailbox_id in (select id from public.fin_mailboxes where connected_by = auth.uid())))
);
create policy "fin_documents insert" on public.fin_documents for insert to authenticated with check (
  public.fin_has_role(array['admin', 'finance_manager', 'employee']) and created_by = auth.uid() and status = 'processing'
);
create policy "fin_documents update" on public.fin_documents for update to authenticated using (
  (public.fin_has_role(array['admin', 'finance_manager']) and public.fin_business_ok(business_id))
  or (public.fin_has_role(array['employee']) and created_by = auth.uid() and status in ('processing', 'review', 'failed'))
) with check (
  (public.fin_has_role(array['admin', 'finance_manager']) and public.fin_business_ok(business_id))
  or (public.fin_has_role(array['employee']) and created_by = auth.uid() and status in ('processing', 'review', 'failed', 'rejected'))
);
create policy "fin_documents delete" on public.fin_documents for delete to authenticated using (public.fin_has_role(array['admin']) or (public.fin_has_role(array['finance_manager']) and status not in ('approved', 'sent')));

-- operations data
create policy "fin_automations read" on public.fin_automations for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_automations write" on public.fin_automations for update to authenticated using (public.fin_has_role(array['admin'])) with check (public.fin_has_role(array['admin']));
create policy "fin_agent_runs read" on public.fin_agent_runs for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_sync_runs read" on public.fin_sync_runs for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or mailbox_id in (select id from public.fin_mailboxes where connected_by = auth.uid()));
create policy "fin_summaries read" on public.fin_summaries for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_integrations read" on public.fin_integrations for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_integrations write" on public.fin_integrations for all to authenticated using (public.fin_has_role(array['admin'])) with check (public.fin_has_role(array['admin']));
create policy "fin_exports read" on public.fin_exports for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager', 'accountant']) and public.fin_business_ok(business_id));
create policy "fin_audit read" on public.fin_audit for select to authenticated using (
  public.fin_has_role(array['admin', 'finance_manager'])
  or (entity = 'document' and entity_id in (select id::text from public.fin_documents))   -- the trail of what you can see
);
-- inserts into runs, summaries, exports and audit happen only through the server or the security-definer functions

-- ============================================================
-- the private bucket: a file is readable only through a document you can read
-- ============================================================
insert into storage.buckets (id, name, public, file_size_limit)
values ('finance-docs', 'finance-docs', false, 15728640)
on conflict (id) do update set public = false;

drop policy if exists "finance docs admin read" on storage.objects;
drop policy if exists "finance docs admin insert" on storage.objects;
drop policy if exists "finance docs admin delete" on storage.objects;
drop policy if exists "finance docs read" on storage.objects;
drop policy if exists "finance docs insert" on storage.objects;
drop policy if exists "finance docs delete" on storage.objects;
create policy "finance docs read" on storage.objects for select to authenticated
  using (bucket_id = 'finance-docs' and (
    exists (select 1 from public.fin_documents d where d.file_path = storage.objects.name)
    or (owner = auth.uid() and public.fin_has_role(array['admin', 'finance_manager', 'employee']))   -- the uploader, before the document row exists
  ));
create policy "finance docs insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'finance-docs' and name like 'uploads/%' and public.fin_has_role(array['admin', 'finance_manager', 'employee']));
create policy "finance docs delete" on storage.objects for delete to authenticated
  using (bucket_id = 'finance-docs' and public.fin_has_role(array['admin']));

-- ============================================================
-- finance-only members stay out of the website admin.
-- The site's own policies trust every signed-in user ("for all to authenticated using (true)").
-- RESTRICTIVE policies are ANDed with them: an accountant or employee cannot write any site table,
-- and cannot read site tables that the public cannot read either (leads, newsletter ...).
-- Re-run this file after adding site tables.
-- ============================================================
do $$
declare t record; public_read boolean;
begin
  for t in select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'public' and c.relkind = 'r' and c.relname not like 'fin\_%' and c.relrowsecurity loop
    execute format('drop policy if exists "fin external no insert" on public.%I', t.relname);
    execute format('drop policy if exists "fin external no update" on public.%I', t.relname);
    execute format('drop policy if exists "fin external no delete" on public.%I', t.relname);
    execute format('drop policy if exists "fin external no read" on public.%I', t.relname);
    execute format('create policy "fin external no insert" on public.%I as restrictive for insert to authenticated with check (not public.fin_is_external())', t.relname);
    execute format('create policy "fin external no update" on public.%I as restrictive for update to authenticated using (not public.fin_is_external())', t.relname);
    execute format('create policy "fin external no delete" on public.%I as restrictive for delete to authenticated using (not public.fin_is_external())', t.relname);
    select exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = t.relname and p.cmd in ('SELECT', 'ALL')
                   and p.permissive = 'PERMISSIVE' and ('anon' = any(p.roles) or 'public' = any(p.roles))) into public_read;
    if not public_read then
      execute format('create policy "fin external no read" on public.%I as restrictive for select to authenticated using (not public.fin_is_external())', t.relname);
    end if;
  end loop;
end $$;
drop policy if exists "fin external no storage write" on storage.objects;
drop policy if exists "fin external no storage update" on storage.objects;
drop policy if exists "fin external no storage delete" on storage.objects;
create policy "fin external no storage write" on storage.objects as restrictive for insert to authenticated with check (bucket_id = 'finance-docs' or not public.fin_is_external());
create policy "fin external no storage update" on storage.objects as restrictive for update to authenticated using (bucket_id = 'finance-docs' or not public.fin_is_external());
create policy "fin external no storage delete" on storage.objects as restrictive for delete to authenticated using (bucket_id = 'finance-docs' or not public.fin_is_external());

grant execute on function public.fin_role(), public.fin_has_role(text[]), public.fin_business_ok(uuid), public.fin_is_external(), public.fin_claim_admin(), public.fin_me(),
  public.fin_record_export(uuid[], uuid, text, text, text, uuid, boolean) to authenticated;
revoke execute on function public.fin_claim_admin(), public.fin_record_export(uuid[], uuid, text, text, text, uuid, boolean) from anon;

-- ============================================================
-- starting data
-- ============================================================
insert into public.fin_businesses (name, sort) select 'קורקוס גרופ', 0 where not exists (select 1 from public.fin_businesses);

insert into public.fin_categories (name, vat_deductible_pct, sort) values
  ('חומרי בניין', 100, 1), ('קבלני משנה', 100, 2), ('ציוד וכלים', 100, 3), ('שכירות', 100, 4),
  ('רכב ודלק', 66.67, 5), ('חשמל, מים וארנונה', 100, 6), ('תקשורת ואינטרנט', 100, 7), ('תוכנה ומנויים', 100, 8),
  ('פרסום ושיווק', 100, 9), ('ייעוץ ושירותים מקצועיים', 100, 10), ('אגרות והיטלים', 0, 11), ('ביטוח', 0, 12),
  ('משרד וציוד משרדי', 100, 13), ('כיבוד ואירוח', 0, 14), ('נסיעות', 100, 15), ('עמלות בנק', 0, 16), ('אחר', 100, 99)
on conflict (name) do nothing;

insert into public.fin_automations (key, name, description, frequency, config) values
  ('daily_scan', 'סריקת תיבות המייל', 'כל התיבות המחוברות נסרקות לחשבוניות חדשות', 'daily', '{}'),
  ('auto_process', 'עיבוד אוטומטי של קבצים חדשים', 'כל קובץ שנאסף או הועלה נקרא מיד ע״י Claude', 'on_event', '{}'),
  ('retry_failed', 'ניסיון חוזר למסמכים שנכשלו', 'מסמך שהקריאה שלו נכשלה מקבל עד 3 ניסיונות', 'daily', '{"max_attempts": 3}'),
  ('amount_flag', 'סימון סכומים חריגים', 'מסמך מעל הסכום מסומן לבדיקה', 'on_event', '{"min_amount": 50000}'),
  ('duplicate_check', 'זיהוי כפילויות', 'אותו קובץ, או אותו ספק עם אותו מספר מסמך', 'on_event', '{}'),
  ('connection_alerts', 'התראה על תיבה מנותקת', 'מייל למנהלים כשתיבה נכשלת', 'daily', '{}'),
  ('missing_docs', 'התראה על מסמכים חסרים', 'ספקים קבועים שלא הגיעה מהם חשבונית החודש', 'monthly', '{}'),
  ('daily_summary', 'סיכום יומי', 'דוח יומי: חדשים, לבדיקה, כפולים, תקלות, מוכנים לייצוא', 'daily', '{"email": true}'),
  ('monthly_package', 'הכנת חבילה חודשית לרו״ח', 'ב-3 לחודש: תזכורת למסמכים מאושרים מהחודש הקודם', 'monthly', '{"day": 3}')
on conflict (key) do nothing;

-- tell PostgREST to pick up the new tables and functions now
notify pgrst, 'reload schema';

-- ============================================================
-- v3 (2026-11-08): master data, smart assignment, allocations, rules engine, control
-- How the spec's tables map here: organizations = this Supabase project (one organization);
-- organization_memberships = fin_members; companies = fin_businesses; document_extractions = fin_documents.extraction
-- (Claude's raw answer, never edited) + field_confidence + ai_snapshot; document_company_assignments = fin_documents.business_id;
-- document_project_allocations = fin_document_allocations; expense_rules = fin_rules (+ fin_rule_hits); approval_records =
-- fin_audit rows with action approved/second_approval; processing_jobs = fin_agent_runs + fin_sync_runs; export_records = fin_exports.
-- ============================================================

-- companies
alter table public.fin_businesses add column if not exists commercial_name text;
alter table public.fin_businesses add column if not exists name_en text;
alter table public.fin_businesses add column if not exists address text;
alter table public.fin_businesses add column if not exists phone text;
alter table public.fin_businesses add column if not exists email text;
alter table public.fin_businesses add column if not exists accounting_system_id text;
alter table public.fin_businesses add column if not exists accountant_name text;
alter table public.fin_businesses add column if not exists notes text;
alter table public.fin_businesses add column if not exists active boolean not null default true;
alter table public.fin_businesses add column if not exists archived_at timestamptz;
do $$ begin
  create unique index if not exists fin_businesses_vat_uq on public.fin_businesses (vat_id) where vat_id is not null and vat_id <> '';
exception when unique_violation then
  raise notice 'two companies share a VAT number: fix them, then re-run this file';
end $$;

-- projects
alter table public.fin_projects add column if not exists project_type text;
alter table public.fin_projects add column if not exists manager_id uuid;
alter table public.fin_projects add column if not exists manager_name text;
alter table public.fin_projects add column if not exists start_date date;
alter table public.fin_projects add column if not exists expected_end date;
alter table public.fin_projects add column if not exists budget numeric(16, 2);
alter table public.fin_projects add column if not exists archived_at timestamptz;

-- suppliers
alter table public.fin_suppliers add column if not exists trading_name text;
alter table public.fin_suppliers add column if not exists vat_number text;
alter table public.fin_suppliers add column if not exists supplier_type text;
alter table public.fin_suppliers add column if not exists contact_person text;
alter table public.fin_suppliers add column if not exists email text;
alter table public.fin_suppliers add column if not exists phone text;
alter table public.fin_suppliers add column if not exists website text;
alter table public.fin_suppliers add column if not exists address text;
alter table public.fin_suppliers add column if not exists status text not null default 'active';
alter table public.fin_suppliers add column if not exists normalized_name text;
alter table public.fin_suppliers add column if not exists suggested_from uuid;   -- the document that suggested it
alter table public.fin_suppliers add column if not exists match_confidence numeric;
alter table public.fin_suppliers add column if not exists approved_by uuid;
alter table public.fin_suppliers add column if not exists archived_at timestamptz;
alter table public.fin_suppliers drop constraint if exists fin_suppliers_status_check;
alter table public.fin_suppliers add constraint fin_suppliers_status_check check (status in ('pending', 'active', 'archived'));
-- one normalizer for supplier names (the server calls it too): legal suffixes removed only as whole words
create or replace function public.fin_norm(t text) returns text language sql immutable as $$
  select nullif(regexp_replace(regexp_replace(regexp_replace(lower(coalesce(t, '')),
    '(בע"מ|בע״מ|\mבעמ\M|ושות׳|ושות''|\mושות\M|ש\.ת\.פ|\mשתפ\M|\(\d+\))', ' ', 'g'),
    '\m(ltd|inc|llc|limited|co)\M\.?', ' ', 'g'), '[^[:alnum:]א-ת]+', '', 'g'), '')
$$;
grant execute on function public.fin_norm(text) to authenticated, service_role;
update public.fin_suppliers set normalized_name = public.fin_norm(name) where normalized_name is distinct from public.fin_norm(name);
update public.fin_suppliers set normalized_name = public.fin_norm(name) where normalized_name is null;
do $$ begin
  create unique index if not exists fin_suppliers_norm_uq on public.fin_suppliers (normalized_name) where normalized_name is not null and status <> 'archived';
exception when unique_violation then
  raise notice 'fin_suppliers has suppliers with the same normalized name: merge them in the suppliers screen, then re-run this file';
end $$;

-- categories
alter table public.fin_categories add column if not exists name_en text;
alter table public.fin_categories add column if not exists description text;
alter table public.fin_categories add column if not exists parent_id uuid references public.fin_categories(id) on delete restrict;
alter table public.fin_categories add column if not exists accounting_code text;
alter table public.fin_categories add column if not exists vat_treatment text;
alter table public.fin_categories add column if not exists business_ids uuid[];
alter table public.fin_categories add column if not exists active boolean not null default true;
alter table public.fin_categories add column if not exists created_at timestamptz default now();
alter table public.fin_categories add column if not exists keywords text[] default '{}';

-- documents: a category is a real relation (category_id), the name stays for exports and history
alter table public.fin_documents add column if not exists category_id uuid references public.fin_categories(id) on delete restrict;
alter table public.fin_documents add column if not exists supplier_email text;
alter table public.fin_documents add column if not exists ai_snapshot jsonb;      -- what the agents proposed, to measure accuracy
alter table public.fin_documents add column if not exists requires_second_approval boolean not null default false;
alter table public.fin_documents add column if not exists first_approved_by uuid;
alter table public.fin_documents add column if not exists first_approved_at timestamptz;
-- a sole approver (the CEO, owner 2026-12-03) completes an approval alone, also above the dual-approval threshold
alter table public.fin_members add column if not exists sole_approver boolean not null default false;
alter table public.fin_documents add column if not exists archived_at timestamptz;
update public.fin_documents d set category_id = c.id from public.fin_categories c where d.category_id is null and d.category = c.name;
create index if not exists fin_documents_category_idx on public.fin_documents (category_id);
create index if not exists fin_documents_business_idx on public.fin_documents (business_id);

-- master data that has documents is archived, never deleted
do $$ begin
  alter table public.fin_documents drop constraint if exists fin_documents_supplier_id_fkey;
  alter table public.fin_documents add constraint fin_documents_supplier_id_fkey foreign key (supplier_id) references public.fin_suppliers(id) on delete restrict;
  alter table public.fin_documents drop constraint if exists fin_documents_project_id_fkey;
  alter table public.fin_documents add constraint fin_documents_project_id_fkey foreign key (project_id) references public.fin_projects(id) on delete restrict;
  alter table public.fin_documents drop constraint if exists fin_documents_business_id_fkey;
  alter table public.fin_documents add constraint fin_documents_business_id_fkey foreign key (business_id) references public.fin_businesses(id) on delete restrict;
  alter table public.fin_projects drop constraint if exists fin_projects_business_id_fkey;
  alter table public.fin_projects add constraint fin_projects_business_id_fkey foreign key (business_id) references public.fin_businesses(id) on delete restrict;
end $$;

-- splitting one invoice across projects. The rows always add up to the document (fin_set_allocations).
create table if not exists public.fin_document_allocations (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.fin_documents(id) on delete cascade,
  project_id uuid not null references public.fin_projects(id) on delete restrict,
  amount numeric(14, 2) not null,
  vat_amount numeric(14, 2),
  note text,
  created_by uuid,
  created_at timestamptz default now()
);
create index if not exists fin_alloc_doc_idx on public.fin_document_allocations (document_id);
create index if not exists fin_alloc_project_idx on public.fin_document_allocations (project_id);
alter table public.fin_document_allocations enable row level security;

create or replace function public.fin_set_allocations(p_document uuid, p_rows jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare d record; s numeric; v numeric; n int; uid uuid := auth.uid(); mail text;
begin
  if not public.fin_has_role(array['admin', 'finance_manager']) then raise exception 'only finance staff can split documents'; end if;
  select * into d from public.fin_documents where id = p_document;
  if d.id is null or not public.fin_business_ok(d.business_id) then raise exception 'document not found'; end if;
  n := coalesce(jsonb_array_length(p_rows), 0);
  if n > 0 then
    select coalesce(sum((r->>'amount')::numeric), 0), coalesce(sum(nullif(r->>'vat_amount', '')::numeric), 0) into s, v from jsonb_array_elements(p_rows) r;
    if abs(s - coalesce(d.total_amount, 0)) > 0.01 then raise exception 'SPLIT_TOTAL:% != %', s, d.total_amount; end if;
    if exists (select 1 from jsonb_array_elements(p_rows) r join public.fin_projects p on p.id = (r->>'project_id')::uuid where d.business_id is not null and p.business_id is distinct from d.business_id) then
      raise exception 'a project of another company cannot share this document';
    end if;
  end if;
  delete from public.fin_document_allocations where document_id = p_document;
  insert into public.fin_document_allocations (document_id, project_id, amount, vat_amount, note, created_by)
  select p_document, (r->>'project_id')::uuid, (r->>'amount')::numeric, nullif(r->>'vat_amount', '')::numeric, r->>'note', uid from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r;
  -- one project: the document points at it; several: the allocations carry the projects
  update public.fin_documents set project_id = case when n = 1 then (p_rows->0->>'project_id')::uuid when n = 0 then project_id else null end where id = p_document;
  select email into mail from public.fin_members where user_id = uid;
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email) values ('document', p_document::text, 'split', jsonb_build_object('rows', p_rows), uid, mail);
  return n;
end $$;
grant execute on function public.fin_set_allocations(uuid, jsonb) to authenticated;

-- moves the documents of a duplicate supplier to the one that stays, then removes the duplicate
create or replace function public.fin_merge_suppliers(p_from uuid, p_into uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare n int; uid uuid := auth.uid(); mail text;
begin
  if not public.fin_has_role(array['admin', 'finance_manager']) then raise exception 'only finance staff can merge suppliers'; end if;
  if p_from = p_into then raise exception 'same supplier'; end if;
  update public.fin_documents set supplier_id = p_into where supplier_id = p_from;
  get diagnostics n = row_count;
  update public.fin_rules set match = jsonb_set(match, '{supplier_id}', to_jsonb(p_into::text)) where match->>'supplier_id' = p_from::text;
  delete from public.fin_suppliers where id = p_from;
  select email into mail from public.fin_members where user_id = uid;
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email) values ('supplier', p_into::text, 'merged', jsonb_build_object('from', p_from, 'documents', n), uid, mail);
  return n;
end $$;
grant execute on function public.fin_merge_suppliers(uuid, uuid) to authenticated;

-- settings the administrator controls (supplier mode, confidence thresholds)
create table if not exists public.fin_settings (
  key text primary key,
  value jsonb not null,
  updated_by uuid,
  updated_at timestamptz default now()
);
insert into public.fin_settings (key, value) values
  ('supplier_mode', '"controlled"'),          -- controlled: new suppliers wait for approval · automatic: created above the threshold
  ('supplier_auto_threshold', '0.92'),
  ('category_auto_threshold', '0.85'),
  ('project_auto_threshold', '0.9'),
  ('second_approval_amount', '50000')
on conflict (key) do nothing;
alter table public.fin_settings enable row level security;

-- rules engine: who changed a rule, and every time it acted
alter table public.fin_rules add column if not exists updated_by uuid;
alter table public.fin_rules add column if not exists updated_at timestamptz default now();
alter table public.fin_rules drop constraint if exists fin_rules_kind_check;
alter table public.fin_rules add constraint fin_rules_kind_check check (kind in (
  'supplier_category', 'supplier_company', 'supplier_project', 'keyword_project', 'project_code', 'sender_company',
  'recipient_company', 'keyword_category', 'amount_flag', 'amount_approval', 'missing_vat_flag'));
create table if not exists public.fin_rule_hits (
  id bigint generated always as identity primary key,
  rule_id uuid references public.fin_rules(id) on delete cascade,
  document_id uuid references public.fin_documents(id) on delete cascade,
  outcome text,                       -- applied | suggested | flagged | overridden
  detail text,
  at timestamptz default now()
);
create index if not exists fin_rule_hits_rule_idx on public.fin_rule_hits (rule_id, at desc);
alter table public.fin_rule_hits enable row level security;

create or replace function public.fin_rules_touch() returns trigger language plpgsql security definer set search_path = '' as $$
declare mail text;
begin
  select email into mail from public.fin_members where user_id = auth.uid();
  if tg_op = 'DELETE' then
    insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email) values ('rule', old.id::text, 'deleted', to_jsonb(old) - 'hits' - 'last_hit_at', auth.uid(), mail);
    return old;
  end if;
  if auth.uid() is not null then new.updated_by := auth.uid(); new.updated_at := now(); end if;
  if tg_op = 'INSERT' or (to_jsonb(new) - 'hits' - 'last_hit_at' - 'updated_at' - 'updated_by') is distinct from (to_jsonb(old) - 'hits' - 'last_hit_at' - 'updated_at' - 'updated_by') then
    insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
    values ('rule', new.id::text, case when tg_op = 'INSERT' then 'created' else 'updated' end, jsonb_build_object('name', new.name, 'kind', new.kind, 'enabled', new.enabled, 'priority', new.priority, 'match', new.match, 'action', new.action), auth.uid(), mail);
  end if;
  return new;
end $$;
drop trigger if exists fin_rules_touch on public.fin_rules;
create trigger fin_rules_touch before insert or update on public.fin_rules for each row execute function public.fin_rules_touch();
drop trigger if exists fin_rules_audit_del on public.fin_rules;
create trigger fin_rules_audit_del after delete on public.fin_rules for each row execute function public.fin_rules_touch();

-- master data trail (suppliers, categories, projects, companies)
create or replace function public.fin_master_audit() returns trigger language plpgsql security definer set search_path = '' as $$
declare mail text; ent text := replace(replace(tg_table_name, 'fin_', ''), 'businesses', 'company');
begin
  ent := case ent when 'suppliers' then 'supplier' when 'categories' then 'category' when 'projects' then 'project' else ent end;
  select email into mail from public.fin_members where user_id = auth.uid();
  if tg_op = 'DELETE' then
    insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email) values (ent, old.id::text, 'deleted', jsonb_build_object('name', old.name), auth.uid(), coalesce(mail, 'agent'));
    return old;
  end if;
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
  values (ent, new.id::text, case when tg_op = 'INSERT' then 'created' when (to_jsonb(new)->>'archived_at') is not null and (to_jsonb(old)->>'archived_at') is null then 'archived' else 'updated' end,
          jsonb_build_object('name', new.name), auth.uid(), coalesce(mail, 'agent'));
  return new;
end $$;
do $$ declare t text; begin
  foreach t in array array['fin_suppliers', 'fin_categories', 'fin_projects', 'fin_businesses'] loop
    execute format('drop trigger if exists fin_master_audit on public.%I', t);
    execute format('create trigger fin_master_audit after insert or update or delete on public.%I for each row execute function public.fin_master_audit()', t);
  end loop;
end $$;

-- supplier name normalization + an approved supplier needs a valid identity
create or replace function public.fin_suppliers_norm() returns trigger language plpgsql as $$
begin
  new.normalized_name := public.fin_norm(new.name);
  new.vat_id := nullif(regexp_replace(coalesce(new.vat_id, ''), '\D', '', 'g'), '');
  if new.status = 'active' and (tg_op = 'INSERT' or old.status = 'pending') and auth.uid() is not null then new.approved_by := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists fin_suppliers_norm on public.fin_suppliers;
create trigger fin_suppliers_norm before insert or update on public.fin_suppliers for each row execute function public.fin_suppliers_norm();

-- documents: keep category_id and category in step, inherit the company of the project, dual approval above the threshold
create or replace function public.fin_documents_relations() returns trigger language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); pb uuid;
begin
  if new.category_id is distinct from (case when tg_op = 'UPDATE' then old.category_id end) and new.category_id is not null then
    select name into new.category from public.fin_categories where id = new.category_id;
  elsif new.category is distinct from (case when tg_op = 'UPDATE' then old.category end) then
    select id into new.category_id from public.fin_categories where name = new.category;
  end if;
  if new.project_id is not null then
    select business_id into pb from public.fin_projects where id = new.project_id;
    if new.business_id is null then new.business_id := pb;
    elsif pb is not null and pb <> new.business_id then raise exception 'PROJECT_COMPANY: the project belongs to another company';
    end if;
  end if;
  -- dual approval: the threshold is the administrator's setting, computed here; a person cannot set or clear the
  -- flag or the first signature through the API
  if tg_op = 'UPDATE' and uid is not null then
    new.first_approved_by := old.first_approved_by; new.first_approved_at := old.first_approved_at;
    new.requires_second_approval := coalesce(abs(new.total_amount), 0) >= coalesce((select (value #>> '{}')::numeric from public.fin_settings where key = 'second_approval_amount'), 0)
      and coalesce((select (value #>> '{}')::numeric from public.fin_settings where key = 'second_approval_amount'), 0) > 0
      or (old.requires_second_approval and new.total_amount is not distinct from old.total_amount);
  end if;
  if tg_op = 'UPDATE' and new.status = 'approved' and old.status <> 'approved' and new.requires_second_approval then
    if exists (select 1 from public.fin_members where user_id = uid and active and sole_approver) then
      -- a sole approver (the CEO) signs alone: the document is approved at once, and the audit says why
      insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
      values ('document', new.id::text, 'sole_approval', jsonb_build_object('total_amount', new.total_amount), uid, (select email from public.fin_members where user_id = uid));
    elsif new.first_approved_by is null and old.first_approved_by is null then
      -- first signature: recorded, the document stays in review until someone else signs
      new.first_approved_by := uid; new.first_approved_at := now(); new.status := old.status;
      insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
      values ('document', new.id::text, 'first_approval', jsonb_build_object('total_amount', new.total_amount), uid, (select email from public.fin_members where user_id = uid));
    elsif coalesce(new.first_approved_by, old.first_approved_by) = uid then
      raise exception 'SECOND_APPROVAL: a second, different approver is required';
    end if;
  end if;
  return new;
end $$;
-- BEFORE triggers run in name order: relations ("fin_documents_a_…") must run before the guard
drop trigger if exists fin_documents_relations on public.fin_documents;
drop trigger if exists fin_documents_a_relations on public.fin_documents;
create trigger fin_documents_a_relations before insert or update on public.fin_documents for each row execute function public.fin_documents_relations();

-- document status: archived (kept, hidden from the work queues)
alter table public.fin_documents drop constraint if exists fin_documents_status_check;
alter table public.fin_documents add constraint fin_documents_status_check check (status in ('processing', 'review', 'approved', 'sent', 'rejected', 'duplicate', 'failed', 'archived'));

-- RLS for the new tables
do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('fin_document_allocations', 'fin_settings', 'fin_rule_hits') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
grant select, insert, update, delete on public.fin_document_allocations, public.fin_settings to authenticated;
grant select on public.fin_rule_hits to authenticated;
revoke all on public.fin_document_allocations, public.fin_settings, public.fin_rule_hits from anon;
create policy "fin_alloc read" on public.fin_document_allocations for select to authenticated using (document_id in (select id from public.fin_documents));
create policy "fin_settings read" on public.fin_settings for select to authenticated using (public.fin_role() is not null);
create policy "fin_settings write" on public.fin_settings for update to authenticated using (public.fin_has_role(array['admin'])) with check (public.fin_has_role(array['admin']));
create policy "fin_rule_hits read" on public.fin_rule_hits for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));

-- permissions per the spec: companies and global rules are admin-only; suppliers, categories, projects are finance staff
drop policy if exists "fin_rules write" on public.fin_rules;
create policy "fin_rules write" on public.fin_rules for all to authenticated using (public.fin_has_role(array['admin'])) with check (public.fin_has_role(array['admin']));
-- an accountant sees the companies they serve; finance staff see suppliers; employees see active ones
drop policy if exists "fin_suppliers read" on public.fin_suppliers;
create policy "fin_suppliers read" on public.fin_suppliers for select to authenticated using (public.fin_role() is not null and (status <> 'pending' or public.fin_has_role(array['admin', 'finance_manager'])));
-- categories limited to some companies stay visible (they are reference data); restriction applies in the screens

insert into public.fin_categories (name, name_en, vat_deductible_pct, sort, keywords) values
  ('פרסום ושיווק', 'Advertising & marketing', 100, 9, '{meta,facebook,google ads,פרסום,קמפיין}'),
  ('ציוד משרדי', 'Office supplies', 100, 13, '{נייר,טונר,משרד}'),
  ('תוכנות ומערכות', 'Software & systems', 100, 8, '{מנוי,subscription,saas,license}'),
  ('שירותים מקצועיים', 'Professional services', 100, 10, '{}'),
  ('ייעוץ משפטי', 'Legal', 100, 10, '{עו״ד,עורך דין,משפטי}'),
  ('הנהלת חשבונות', 'Accounting', 100, 10, '{רו״ח,הנהלת חשבונות}'),
  ('ציוד בנייה', 'Construction equipment', 100, 3, '{מקדחה,פיגום,ציוד}'),
  ('תחבורה ורכב', 'Transport & vehicles', 66.67, 5, '{דלק,חניה,ליסינג}'),
  ('תקשורת', 'Telecom', 100, 7, '{אינטרנט,סלולר}'),
  ('שכירות ואחזקה', 'Rent & maintenance', 100, 4, '{שכירות,אחזקה}'),
  ('ביטוחים', 'Insurance', 0, 12, '{ביטוח,פוליסה}'),
  ('מימון וריבית', 'Finance & interest', 0, 16, '{ריבית,עמלה}'),
  ('הוצאות כלליות', 'General', 100, 98, '{}')
on conflict (name) do update set name_en = coalesce(public.fin_categories.name_en, excluded.name_en), keywords = case when public.fin_categories.keywords = '{}' then excluded.keywords else public.fin_categories.keywords end;
update public.fin_categories set keywords = '{צבע,בלוקים,מלט,ברזל,חומרי בניין}', name_en = coalesce(name_en, 'Building materials') where name = 'חומרי בניין';
update public.fin_categories set name_en = coalesce(name_en, 'Subcontractors') where name = 'קבלני משנה';

notify pgrst, 'reload schema';

-- ============================================================
-- v4 (2026-11-08): old receipts (mailbox backfill), mobile scanners (WhatsApp), cloud sync (Google Drive, Dropbox)
-- ============================================================

-- the period a mailbox covers; "old receipts" moves sync_from back and scans the gap once
alter table public.fin_mailboxes add column if not exists sync_from date;
alter table public.fin_mailboxes add column if not exists backfill_pending boolean not null default false;
update public.fin_mailboxes set sync_from = (created_at - make_interval(days => coalesce(days_back, 90)))::date where sync_from is null;

-- phones allowed to send documents to the office WhatsApp number
create table if not exists public.fin_whatsapp_senders (
  id uuid primary key default gen_random_uuid(),
  phone text not null unique,                 -- digits only, 972…
  label text,
  user_id uuid,
  business_id uuid references public.fin_businesses(id) on delete set null,
  active boolean not null default true,
  docs_count int not null default 0,
  last_received_at timestamptz,
  created_by uuid,
  created_at timestamptz default now()
);
alter table public.fin_whatsapp_senders enable row level security;

-- every incoming WhatsApp message, accepted or refused (nothing disappears silently)
create table if not exists public.fin_whatsapp_inbox (
  id uuid primary key default gen_random_uuid(),
  message_id text unique,
  phone text,
  sender_id uuid references public.fin_whatsapp_senders(id) on delete set null,
  kind text,
  file_name text,
  outcome text not null,                      -- imported | duplicate | refused_unknown_number | unsupported | failed | not_financial
  document_id uuid references public.fin_documents(id) on delete set null,
  detail text,
  at timestamptz default now()
);
alter table public.fin_whatsapp_inbox enable row level security;

-- cloud folders that receive copies of documents
create table if not exists public.fin_cloud_targets (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('gdrive', 'dropbox')),
  account_email text,
  folder text not null default 'Kurkoos Finance',
  structure text not null default '{company}/{period}',
  statuses text[] not null default '{approved,sent}',
  business_id uuid references public.fin_businesses(id) on delete cascade,
  enabled boolean not null default true,
  status text not null default 'active' check (status in ('active', 'error', 'revoked')),
  last_sync_at timestamptz,
  last_error text,
  files_synced int not null default 0,
  connected_by uuid,
  created_at timestamptz default now()
);
create table if not exists public.fin_cloud_secrets (
  target_id uuid primary key references public.fin_cloud_targets(id) on delete cascade,
  refresh_token text not null,
  access_token text,
  expires_at timestamptz,
  folder_cache jsonb not null default '{}'::jsonb,   -- path → remote folder id (Drive)
  updated_at timestamptz default now()
);
create table if not exists public.fin_cloud_synced (
  target_id uuid references public.fin_cloud_targets(id) on delete cascade,
  document_id uuid references public.fin_documents(id) on delete cascade,
  remote_id text,
  path text,
  at timestamptz default now(),
  primary key (target_id, document_id)
);
alter table public.fin_cloud_targets enable row level security;
alter table public.fin_cloud_secrets enable row level security;
alter table public.fin_cloud_synced enable row level security;

do $$
declare p record;
begin
  for p in select policyname, tablename from pg_policies where schemaname = 'public' and tablename in ('fin_whatsapp_senders', 'fin_whatsapp_inbox', 'fin_cloud_targets', 'fin_cloud_synced') loop
    execute format('drop policy %I on public.%I', p.policyname, p.tablename);
  end loop;
end $$;
revoke all on public.fin_cloud_secrets from anon, authenticated;
revoke all on public.fin_whatsapp_senders, public.fin_whatsapp_inbox, public.fin_cloud_targets, public.fin_cloud_synced from anon;
grant select, insert, update, delete on public.fin_whatsapp_senders, public.fin_cloud_targets to authenticated;
grant select on public.fin_whatsapp_inbox, public.fin_cloud_synced to authenticated;
-- a member registers their own phone; finance staff manage all phones
create policy "fin_wa_senders read" on public.fin_whatsapp_senders for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or user_id = auth.uid());
create policy "fin_wa_senders insert" on public.fin_whatsapp_senders for insert to authenticated with check (public.fin_has_role(array['admin', 'finance_manager']) or (public.fin_has_role(array['employee']) and user_id = auth.uid()));
create policy "fin_wa_senders update" on public.fin_whatsapp_senders for update to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or user_id = auth.uid()) with check (public.fin_has_role(array['admin', 'finance_manager']) or user_id = auth.uid());
create policy "fin_wa_senders delete" on public.fin_whatsapp_senders for delete to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or user_id = auth.uid());
create policy "fin_wa_inbox read" on public.fin_whatsapp_inbox for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or sender_id in (select id from public.fin_whatsapp_senders where user_id = auth.uid()));
-- cloud folders: admins connect and change them, finance managers see them
create policy "fin_cloud read" on public.fin_cloud_targets for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
create policy "fin_cloud write" on public.fin_cloud_targets for update to authenticated using (public.fin_has_role(array['admin'])) with check (public.fin_has_role(array['admin']));
create policy "fin_cloud delete" on public.fin_cloud_targets for delete to authenticated using (public.fin_has_role(array['admin']));
create policy "fin_cloud synced read" on public.fin_cloud_synced for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));

alter table public.fin_agent_runs drop constraint if exists fin_agent_runs_agent_check;
alter table public.fin_agent_runs add constraint fin_agent_runs_agent_check check (agent in ('scanner', 'collector', 'ocr', 'validation', 'classification', 'export', 'summary', 'cloud', 'whatsapp', 'outbound'));
insert into public.fin_automations (key, name, description, frequency, config) values
  ('cloud_sync', 'סנכרון לענן', 'מסמכים מאושרים מועתקים לתיקיות ב-Google Drive וב-Dropbox', 'daily', '{}')
on conflict (key) do nothing;

notify pgrst, 'reload schema';

-- ============================================================
-- v4.1 (2026-11-08): review fixes for the connection screens
-- ============================================================

-- "old receipts" scans only the gap [sync_from, backfill_until), so a busy mailbox still reaches it
alter table public.fin_mailboxes add column if not exists backfill_until date;

-- one cloud sync per target at a time (cron and the button can overlap)
alter table public.fin_cloud_targets add column if not exists syncing_until timestamptz;
alter table public.fin_cloud_targets add column if not exists files_failed int not null default 0;

-- OAuth state is single use
create table if not exists public.fin_oauth_used (nonce text primary key, at timestamptz default now());
alter table public.fin_oauth_used enable row level security;
revoke all on public.fin_oauth_used from anon, authenticated;

-- claims a target for one sync run (true) or reports that another run holds it (false)
create or replace function public.fin_cloud_lock(p_target uuid, p_minutes int default 5)
returns boolean language sql volatile security definer set search_path = '' as $$
  with c as (update public.fin_cloud_targets set syncing_until = now() + make_interval(mins => p_minutes)
             where id = p_target and (syncing_until is null or syncing_until < now()) returning 1)
  select exists (select 1 from c);
$$;
revoke all on function public.fin_cloud_lock(uuid, int) from public, anon, authenticated;
grant execute on function public.fin_cloud_lock(uuid, int) to service_role;

-- documents a cloud target still needs, filtered in SQL (no page cap that stalls after the oldest N)
create or replace function public.fin_cloud_pending(p_target uuid, p_limit int default 200)
returns setof public.fin_documents language sql stable security definer set search_path = '' as $$
  select d.* from public.fin_documents d, public.fin_cloud_targets t
  where t.id = p_target and d.status = any(t.statuses) and d.file_path is not null
    and (t.business_id is null or d.business_id = t.business_id)
    and not exists (select 1 from public.fin_cloud_synced s where s.target_id = t.id and s.document_id = d.id)
  order by d.created_at, d.id limit greatest(1, least(p_limit, 1000));
$$;
revoke all on function public.fin_cloud_pending(uuid, int) from public, anon, authenticated;
grant execute on function public.fin_cloud_pending(uuid, int) to service_role;

-- a phone may be registered only for a company the user may see; employees register only their own phone
drop policy if exists "fin_wa_senders insert" on public.fin_whatsapp_senders;
drop policy if exists "fin_wa_senders update" on public.fin_whatsapp_senders;
create policy "fin_wa_senders insert" on public.fin_whatsapp_senders for insert to authenticated with check (
  public.fin_business_ok(business_id)
  and (public.fin_has_role(array['admin', 'finance_manager']) or (public.fin_has_role(array['employee']) and user_id = auth.uid())));
create policy "fin_wa_senders update" on public.fin_whatsapp_senders for update to authenticated
  using (public.fin_has_role(array['admin', 'finance_manager']) or user_id = auth.uid())
  with check (public.fin_business_ok(business_id) and (public.fin_has_role(array['admin', 'finance_manager']) or user_id = auth.uid()));
-- counters belong to the server
revoke update on public.fin_whatsapp_senders from authenticated;
grant update (label, business_id, user_id, active) on public.fin_whatsapp_senders to authenticated;

notify pgrst, 'reload schema';

-- ============================================================
-- v5 (2026-11-08): automatic delivery (webhooks + email forwarding), organization view
-- ============================================================

-- where documents are sent automatically: a webhook (signed JSON) or an email address (the file as an attachment)
create table if not exists public.fin_outbound (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('webhook', 'email')),
  name text,
  target text not null,                          -- https URL or email address
  events text[] not null default '{document.received}',
  business_id uuid references public.fin_businesses(id) on delete set null,
  enabled boolean not null default true,
  sent_count int not null default 0,
  fail_count int not null default 0,
  last_status text,
  last_at timestamptz,
  created_by uuid,
  created_at timestamptz default now()
);
-- the webhook signing secret, server only
create table if not exists public.fin_outbound_secrets (
  outbound_id uuid primary key references public.fin_outbound(id) on delete cascade,
  secret text not null
);
-- one row per (destination, event, document); the server drains it with retries
create table if not exists public.fin_outbound_queue (
  id bigserial primary key,
  outbound_id uuid not null references public.fin_outbound(id) on delete cascade,
  event text not null,
  document_id uuid references public.fin_documents(id) on delete cascade,
  attempts int not null default 0,
  next_at timestamptz not null default now(),
  done_at timestamptz,
  last_status int,
  last_error text,
  created_at timestamptz default now(),
  unique (outbound_id, event, document_id)
);
create index if not exists fin_outbound_queue_due on public.fin_outbound_queue (next_at) where done_at is null;
alter table public.fin_outbound enable row level security;
alter table public.fin_outbound_secrets enable row level security;
alter table public.fin_outbound_queue enable row level security;
revoke all on public.fin_outbound_secrets from anon, authenticated;
revoke all on public.fin_outbound, public.fin_outbound_queue from anon;
revoke insert, update, delete on public.fin_outbound, public.fin_outbound_queue from authenticated;
grant select on public.fin_outbound, public.fin_outbound_queue to authenticated;
drop policy if exists "fin_outbound read" on public.fin_outbound;
drop policy if exists "fin_outbound_queue read" on public.fin_outbound_queue;
create policy "fin_outbound read" on public.fin_outbound for select to authenticated using (public.fin_has_role(array['admin']));
create policy "fin_outbound_queue read" on public.fin_outbound_queue for select to authenticated using (public.fin_has_role(array['admin']));

-- document events: received (read and waiting for review), approved, rejected, exported
create or replace function public.fin_outbound_enqueue() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ev text;
begin
  if tg_op = 'INSERT' then
    ev := case when new.status in ('review', 'failed') then 'document.received' end;
  elsif new.status is distinct from old.status then
    ev := case
      when new.status in ('review', 'failed') and old.status in ('processing', 'failed') then 'document.received'
      when new.status = 'approved' then 'document.approved'
      when new.status = 'rejected' then 'document.rejected'
      when new.status = 'sent' then 'document.exported'
    end;
  end if;
  if ev is null then return new; end if;
  insert into public.fin_outbound_queue (outbound_id, event, document_id)
  select o.id, ev, new.id from public.fin_outbound o
  where o.enabled and ev = any(o.events) and (o.business_id is null or o.business_id = new.business_id)
  on conflict do nothing;
  return new;
end $$;
drop trigger if exists fin_documents_outbound on public.fin_documents;
create trigger fin_documents_outbound after insert or update of status on public.fin_documents for each row execute function public.fin_outbound_enqueue();

alter table public.fin_agent_runs drop constraint if exists fin_agent_runs_agent_check;
alter table public.fin_agent_runs add constraint fin_agent_runs_agent_check check (agent in ('scanner', 'collector', 'ocr', 'validation', 'classification', 'export', 'summary', 'cloud', 'whatsapp', 'outbound'));
insert into public.fin_automations (key, name, description, frequency, config) values
  ('outbound', 'שליחה אוטומטית', 'מסמכים חדשים ושינויי סטטוס נשלחים ל-webhook ולכתובות המייל שהוגדרו', 'on_event', '{}')
on conflict (key) do nothing;

-- one accounting system per company (a second one would export the same documents twice)
alter table public.fin_integrations drop constraint if exists fin_integrations_provider_check;
alter table public.fin_integrations add constraint fin_integrations_provider_check check (provider in ('file', 'icount', 'morning', 'hashavshevet', 'rivhit', 'priority', 'sumit', 'paperless'));
do $$ begin
  create unique index if not exists fin_integrations_one_api_per_business
    on public.fin_integrations (coalesce(business_id, '00000000-0000-0000-0000-000000000000'::uuid))
    where enabled and provider not in ('file', 'hashavshevet');
exception when unique_violation then
  raise notice 'two accounting systems are enabled for one company: disable one, then run this file again';
end $$;

notify pgrst, 'reload schema';

-- v5.1: delivery counters are incremented in one statement (parallel flushes do not lose counts)
create or replace function public.fin_outbound_count(p_id uuid, p_ok boolean, p_status text)
returns void language sql volatile security definer set search_path = '' as $$
  update public.fin_outbound set
    sent_count = sent_count + case when p_ok then 1 else 0 end,
    fail_count = fail_count + case when p_ok then 0 else 1 end,
    last_status = left(p_status, 300), last_at = now()
  where id = p_id;
$$;
revoke all on function public.fin_outbound_count(uuid, boolean, text) from public, anon, authenticated;
grant execute on function public.fin_outbound_count(uuid, boolean, text) to service_role;
notify pgrst, 'reload schema';

-- ============================================================
-- v8 (2026-11-08): accountant delivery history
-- ============================================================
-- every "send to the accountant": who, to whom, which documents, and what the mail provider answered.
-- 'sent' means the provider accepted the message (it returned an id); a failure is kept with its reason.
create table if not exists public.fin_deliveries (
  id uuid primary key default gen_random_uuid(),
  channel text not null default 'email' check (channel in ('email', 'whatsapp')),
  recipients text[] not null,
  document_ids uuid[] not null,
  documents_count int not null,
  total numeric(14, 2),
  period text,
  status text not null check (status in ('sent', 'failed')),
  provider_id text,
  error text,
  attached int, linked int,
  created_by uuid, created_by_email text,
  created_at timestamptz default now()
);
create index if not exists fin_deliveries_at on public.fin_deliveries (created_at desc);
alter table public.fin_deliveries enable row level security;
revoke all on public.fin_deliveries from anon;
revoke insert, update, delete on public.fin_deliveries from authenticated;
grant select on public.fin_deliveries to authenticated;
drop policy if exists "fin_deliveries read" on public.fin_deliveries;
create policy "fin_deliveries read" on public.fin_deliveries for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager', 'accountant']));
notify pgrst, 'reload schema';

-- ============================================================
-- v9 (2026-11-08): the collection engine — stages, retries with backoff, duplicate links, quality, AI usage
-- ============================================================
alter table public.fin_documents add column if not exists stage text;                 -- received | ocr | validating | matching | ready | failed | dead
alter table public.fin_documents add column if not exists stage_at timestamptz;
alter table public.fin_documents add column if not exists next_retry_at timestamptz;   -- a failed read is retried with growing gaps
alter table public.fin_documents add column if not exists duplicate_of uuid references public.fin_documents(id) on delete set null;
alter table public.fin_documents add column if not exists duplicate_state text;        -- suspected | confirmed | dismissed
alter table public.fin_documents add column if not exists quality jsonb;               -- image/document quality as Claude saw it
alter table public.fin_documents add column if not exists page_count int;
alter table public.fin_documents add column if not exists ai_tokens_in int not null default 0;
alter table public.fin_documents add column if not exists ai_tokens_out int not null default 0;
alter table public.fin_documents add column if not exists ai_calls int not null default 0;
create index if not exists fin_documents_retry on public.fin_documents (next_retry_at) where status = 'failed';
create index if not exists fin_documents_stuck on public.fin_documents (stage_at) where status = 'processing';
create index if not exists fin_documents_dup on public.fin_documents (duplicate_of) where duplicate_of is not null;

-- the morning report inherits the owner's choice for the old daily summary (email or not)
insert into public.fin_automations (key, name, description, frequency, config, enabled)
select 'morning_report', 'דוח בוקר', 'סיכום האיסוף של הלילה, נשלח בבוקר למנהלים', 'daily', coalesce((select config from public.fin_automations where key = 'daily_summary'), '{"email": true}'), coalesce((select enabled from public.fin_automations where key = 'daily_summary'), true)
on conflict (key) do nothing;
-- collection runs once a night only (cost): there is no day collection
delete from public.fin_automations where key = 'day_collection';
insert into public.fin_settings (key, value) values ('engine_tick', '{"at": null}') on conflict (key) do nothing;

notify pgrst, 'reload schema';

-- one engine tick at a time (the night cron, the morning cron and people opening the app can overlap)
create or replace function public.fin_engine_claim(p_minutes int default 5)
returns boolean language sql volatile security definer set search_path = '' as $$
  with c as (update public.fin_settings set value = jsonb_build_object('at', now()), updated_at = now()
             where key = 'engine_tick' and (value->>'at' is null or (value->>'at')::timestamptz < now() - make_interval(mins => p_minutes)) returning 1)
  select exists (select 1 from c);
$$;
revoke all on function public.fin_engine_claim(int) from public, anon, authenticated;
grant execute on function public.fin_engine_claim(int) to service_role;
notify pgrst, 'reload schema';

-- v9.1: one reader per document. The attempt is counted when the reading starts, so a function that dies half way
-- still moves the document towards "a person needs to look" instead of being read again forever.
alter table public.fin_documents add column if not exists failures int not null default 0;   -- failed readings in a row
create or replace function public.fin_doc_claim(p_id uuid, p_next timestamptz)
returns int language sql volatile security definer set search_path = '' as $$
  update public.fin_documents
     set stage = 'ocr', stage_at = now(), attempts = attempts + 1, failures = failures + 1, next_retry_at = p_next
   where id = p_id and status in ('processing', 'failed', 'review', 'duplicate')
     and not (coalesce(stage, '') = 'ocr' and coalesce(stage_at, 'epoch'::timestamptz) > now() - interval '3 minutes')
  returning attempts;
$$;
revoke all on function public.fin_doc_claim(uuid, timestamptz) from public, anon, authenticated;
grant execute on function public.fin_doc_claim(uuid, timestamptz) to service_role;
notify pgrst, 'reload schema';

-- ============================================================
-- v10 (2026-11-09): Drive by year and Hebrew month, links back to the copy, a real connection test,
-- documents that are not invoices are skipped (and listed), and what kind of document each one is
-- ============================================================
-- new folders are "<folder>/<year>/<month>" by the date on the document; a folder that never copied a file moves to it
alter table public.fin_cloud_targets alter column structure set default '{year}/{month}';
update public.fin_cloud_targets set structure = '{year}/{month}' where structure = '{company}/{period}' and files_synced = 0;
alter table public.fin_cloud_targets add column if not exists last_test_at timestamptz;
alter table public.fin_cloud_targets add column if not exists last_test_ok boolean;
alter table public.fin_cloud_targets add column if not exists last_test_link text;
alter table public.fin_cloud_targets add column if not exists last_test_error text;
alter table public.fin_cloud_synced add column if not exists web_link text;       -- opens the copy in Drive / Dropbox
alter table public.fin_cloud_synced add column if not exists file_name text;

-- what the reader decided the document is (tax_invoice, receipt, quote, contract, ...) and how sure it is
alter table public.fin_documents add column if not exists document_class text;
alter table public.fin_documents add column if not exists relevance numeric;

-- files the engine read and did not keep because they are not invoices or receipts: no financial record, only this line
create table if not exists public.fin_skipped (
  id uuid primary key default gen_random_uuid(),
  source text,
  mailbox_id uuid references public.fin_mailboxes(id) on delete set null,
  email_subject text,
  email_from text,
  file_name text,
  file_hash text,
  document_class text,
  confidence numeric,
  reason text,
  at timestamptz default now()
);
create index if not exists fin_skipped_at on public.fin_skipped (at desc);
alter table public.fin_skipped enable row level security;
revoke all on public.fin_skipped from anon;
revoke insert, update, delete on public.fin_skipped from authenticated;
grant select on public.fin_skipped to authenticated;
drop policy if exists "fin_skipped read" on public.fin_skipped;
create policy "fin_skipped read" on public.fin_skipped for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
notify pgrst, 'reload schema';
-- the accountant's fixed address: offered in every "send to the accountant", next to the company's own address
insert into public.fin_settings (key, value) values ('accountant_email', '""') on conflict (key) do nothing;
-- the screens record exports and downloads made in the browser (Excel, CSV, originals) in the activity log.
-- Only these actions, only by members, and the user is taken from the session (never from the request).
create or replace function public.fin_log(p_action text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare mail text;
begin
  if not public.fin_has_role(array['admin', 'finance_manager', 'employee', 'accountant']) then raise exception 'FORBIDDEN'; end if;
  if p_action not in ('exported_excel', 'exported_csv', 'downloaded_originals', 'printed', 'downloaded_document') then raise exception 'BAD_ACTION'; end if;
  select email into mail from public.fin_members where user_id = auth.uid();
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
  values ('export', null, p_action, coalesce(p_details, '{}'::jsonb) - 'user', auth.uid(), mail);
end $$;
revoke all on function public.fin_log(text, jsonb) from public, anon;
grant execute on function public.fin_log(text, jsonb) to authenticated;
notify pgrst, 'reload schema';

-- v10.1 (review fixes): shares by email are not deliveries to the accountant; the browser log line stays small
alter table public.fin_deliveries add column if not exists kind text not null default 'accountant';
create or replace function public.fin_log(p_action text, p_details jsonb default '{}'::jsonb)
returns void language plpgsql volatile security definer set search_path = '' as $$
declare mail text;
begin
  if not public.fin_has_role(array['admin', 'finance_manager', 'employee', 'accountant']) then raise exception 'FORBIDDEN'; end if;
  if p_action not in ('exported_excel', 'exported_csv', 'downloaded_originals', 'printed', 'downloaded_document') then raise exception 'BAD_ACTION'; end if;
  if length(coalesce(p_details, '{}'::jsonb)::text) > 12000 then raise exception 'TOO_LARGE'; end if;
  select email into mail from public.fin_members where user_id = auth.uid();
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
  values ('export', null, p_action, coalesce(p_details, '{}'::jsonb) - 'user', auth.uid(), mail);
end $$;
revoke all on function public.fin_log(text, jsonb) from public, anon;
grant execute on function public.fin_log(text, jsonb) to authenticated;
notify pgrst, 'reload schema';

-- ============================================================
-- v11 (2026-11-09): a group of companies — how each document got its company (certain / likely / by a person),
-- so a person's correction teaches the next document and the CEO view can show what is verified
-- ============================================================
alter table public.fin_documents add column if not exists business_source text;   -- auto | auto_likely | manual
create index if not exists fin_documents_business on public.fin_documents (business_id, issue_date);
create index if not exists fin_documents_unassigned on public.fin_documents (created_at) where business_id is null;
create index if not exists fin_documents_supplier_hist on public.fin_documents (supplier_id, updated_at desc);
notify pgrst, 'reload schema';
-- the documents list is read in pages ordered by (created_at desc, id): without this index every page sorts the table
create index if not exists fin_documents_list_order on public.fin_documents (created_at desc, id);
create index if not exists fin_allocations_list_order on public.fin_document_allocations (created_at, id);

-- ============================================================
-- v12 (2026-11-09): sign-in security — two-step sign-in (TOTP) for the roles that need it, sessions that can be ended
-- from anywhere, a record of every sign-in and failed attempt, and blocked users
-- ============================================================
-- which roles must sign in with a second step. Changing this row is the only switch: no code change.
-- sign-in is a password only by default (the owner's decision, v14); an admin can require the authenticator app for chosen
-- roles in Settings › security. Installations that had the old default get it switched off once; a later choice stays.
insert into public.fin_settings (key, value) values ('mfa_required_roles', '[]') on conflict (key) do nothing;
do $$ begin
  if not exists (select 1 from public.fin_settings where key = 'mfa_password_only_v14') then
    update public.fin_settings set value = '[]' where key = 'mfa_required_roles';
    insert into public.fin_settings (key, value) values ('mfa_password_only_v14', 'true');
  end if;
end $$;
-- no sign-out for inactivity by default (the owner's decision, v15); an admin can choose a limit in Settings › security.
-- Installations still on the old 30-minute default get it switched off once; a later choice stays.
insert into public.fin_settings (key, value) values ('idle_minutes', '0') on conflict (key) do nothing;
do $$ begin
  if not exists (select 1 from public.fin_settings where key = 'idle_off_v15') then
    update public.fin_settings set value = '0' where key = 'idle_minutes' and value = '30'::jsonb;
    insert into public.fin_settings (key, value) values ('idle_off_v15', 'true');
  end if;
end $$;

create or replace function public.fin_mfa_roles() returns text[]
language sql stable security definer set search_path = '' as $$
  select coalesce((select array(select jsonb_array_elements_text(value)) from public.fin_settings where key = 'mfa_required_roles' and jsonb_typeof(value) = 'array'), '{}'::text[])
$$;

-- the one permission check every policy uses. Three conditions, all enforced here and not only in the screens:
--  1. an active member with one of the roles;
--  2. a role that requires a second step only counts after it (the token's aal is aal2);
--  3. the session still exists: "sign out everywhere" and blocking end database access at once, not when the token expires.
create or replace function public.fin_has_role(roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select m.role = any(roles)
       and (not (m.role = any(public.fin_mfa_roles())) or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2')
       and (auth.jwt() ->> 'session_id' is null or exists (select 1 from auth.sessions s where s.id = (auth.jwt() ->> 'session_id')::uuid))
    from public.fin_members m where m.user_id = auth.uid() and m.active), false)
$$;

-- what the sign-in screen needs before any data: my role and whether it requires the second step
create or replace function public.fin_my_security() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', m.role, 'active', m.active, 'mfa_required', m.role = any(public.fin_mfa_roles()),
    'idle_minutes', coalesce((select (value #>> '{}')::int from public.fin_settings where key = 'idle_minutes'), 0))
  from public.fin_members m where m.user_id = auth.uid()
$$;
revoke all on function public.fin_my_security() from public, anon;
grant execute on function public.fin_my_security() to authenticated;

-- every sign-in, failed attempt, second step, sign-out everywhere and block; written only by the server
create table if not exists public.fin_login_events (
  id bigint generated always as identity primary key,
  user_id uuid,
  email text,
  kind text not null check (kind in ('signed_in', 'failed', 'mfa_enrolled', 'mfa_verified', 'mfa_failed', 'mfa_removed', 'signed_out_all', 'sessions_ended', 'blocked', 'unblocked', 'idle_timeout')),
  ip text,
  user_agent text,
  device_id text,
  new_device boolean,
  at timestamptz default now()
);
create index if not exists fin_login_events_user on public.fin_login_events (user_id, at desc);
create index if not exists fin_login_events_at on public.fin_login_events (at desc);
alter table public.fin_login_events enable row level security;
revoke all on public.fin_login_events from anon;
revoke insert, update, delete on public.fin_login_events from authenticated;
grant select on public.fin_login_events to authenticated;
drop policy if exists "fin_login_events read" on public.fin_login_events;
create policy "fin_login_events read" on public.fin_login_events for select to authenticated using (user_id = auth.uid() or public.fin_has_role(array['admin']));

-- end every session of a user (blocking, "sign out from all devices" by an admin). Server only.
create or replace function public.fin_end_sessions(p_user uuid) returns int
language plpgsql volatile security definer set search_path = '' as $$
declare n int;
begin
  delete from auth.sessions where user_id = p_user;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.fin_end_sessions(uuid) from public, anon, authenticated;
grant execute on function public.fin_end_sessions(uuid) to service_role;

-- sessions and second-step factors of the members, for the user management screen (admins only, read from the server)
create or replace function public.fin_member_security() returns table (user_id uuid, sessions int, last_seen timestamptz, mfa boolean, last_sign_in timestamptz, banned_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id,
    (select count(*)::int from auth.sessions s where s.user_id = m.user_id),
    (select max(coalesce(s.refreshed_at, s.updated_at, s.created_at)) from auth.sessions s where s.user_id = m.user_id),
    exists (select 1 from auth.mfa_factors f where f.user_id = m.user_id and f.status = 'verified'),
    (select u.last_sign_in_at from auth.users u where u.id = m.user_id),
    (select u.banned_until from auth.users u where u.id = m.user_id)
  from public.fin_members m
$$;
revoke all on function public.fin_member_security() from public, anon, authenticated;
grant execute on function public.fin_member_security() to service_role;
notify pgrst, 'reload schema';

-- v12.1: the session check must never take the system down. If this database's role cannot read auth.sessions
-- (privileges differ between projects), the check is skipped and fin_session_check_ok() says so; the rest still applies.
create or replace function public.fin_session_alive() returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare sid text := auth.jwt() ->> 'session_id';
begin
  if sid is null then return true; end if;
  return exists (select 1 from auth.sessions s where s.id = sid::uuid);
exception when insufficient_privilege or undefined_table then
  return true;
end $$;
revoke all on function public.fin_session_alive() from public, anon, authenticated;
-- to verify after applying in production: select public.fin_session_check_ok();  -- true = ended sessions are refused at once
create or replace function public.fin_session_check_ok() returns boolean
language plpgsql stable security definer set search_path = '' as $$
begin
  perform 1 from auth.sessions limit 1;
  return true;
exception when insufficient_privilege or undefined_table then
  return false;
end $$;
revoke all on function public.fin_session_check_ok() from public, anon;
grant execute on function public.fin_session_check_ok() to authenticated;
create or replace function public.fin_has_role(roles text[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((
    select m.role = any(roles)
       and (not (m.role = any(public.fin_mfa_roles())) or coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2')
       and public.fin_session_alive()
    from public.fin_members m where m.user_id = auth.uid() and m.active), false)
$$;
notify pgrst, 'reload schema';

-- ============================================================
-- v13 (2026-11-09): a first-run welcome (name, WhatsApp phone, connect the inbox) once per person
-- ============================================================
alter table public.fin_members add column if not exists onboarded_at timestamptz;
-- everyone who is already working in the system counts as onboarded; only people who join from now on see the welcome
update public.fin_members set onboarded_at = coalesce(onboarded_at, created_at, now()) where onboarded_at is null and created_at < now() - interval '1 minute';
insert into public.fin_settings (key, value) values ('onboarding_enabled', 'true') on conflict (key) do nothing;

create or replace function public.fin_my_security() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', m.role, 'active', m.active, 'mfa_required', m.role = any(public.fin_mfa_roles()),
    'idle_minutes', coalesce((select (value #>> '{}')::int from public.fin_settings where key = 'idle_minutes'), 0),
    'full_name', m.full_name,
    'onboard', m.onboarded_at is null and coalesce((select (value #>> '{}')::boolean from public.fin_settings where key = 'onboarding_enabled'), true))
  from public.fin_members m where m.user_id = auth.uid()
$$;

-- the welcome's last step: my own name (members cannot edit their own row otherwise) and "done"
create or replace function public.fin_finish_onboarding(p_name text default null) returns void
language sql volatile security definer set search_path = '' as $$
  update public.fin_members
     set onboarded_at = now(),
         full_name = coalesce(nullif(btrim(left(p_name, 120)), ''), full_name)
   where user_id = auth.uid();
$$;
revoke all on function public.fin_finish_onboarding(text) from public, anon;
grant execute on function public.fin_finish_onboarding(text) to authenticated;
notify pgrst, 'reload schema';

-- v13.1: how each company reports — VAT period, type of business, fiscal year, currency and date format, the
-- accountant's office, and the file formats sent to them. Edited in Settings › חברות ודיווח.
alter table public.fin_businesses add column if not exists report_settings jsonb not null default '{}'::jsonb;
notify pgrst, 'reload schema';

-- v13.2: attachments (נספחים) — extra files (a delivery note, a signed order, a payment slip) or a link to another
-- document. Visible to whoever can see the document; every add and remove is written to the document's history.
create table if not exists public.fin_document_attachments (
  id uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.fin_documents(id) on delete cascade,
  kind text not null check (kind in ('file', 'link')),
  file_path text,
  file_name text,
  file_mime text,
  file_size int,
  linked_document_id uuid references public.fin_documents(id) on delete cascade,
  note text,
  created_by uuid default auth.uid(),
  created_at timestamptz default now(),
  check ((kind = 'file' and file_path is not null) or (kind = 'link' and linked_document_id is not null))
);
create index if not exists fin_attachments_doc on public.fin_document_attachments (document_id, created_at);
create unique index if not exists fin_attachments_link_uq on public.fin_document_attachments (document_id, linked_document_id) where kind = 'link';
alter table public.fin_document_attachments enable row level security;
revoke all on public.fin_document_attachments from anon;
grant select, insert, delete on public.fin_document_attachments to authenticated;
drop policy if exists "fin_attachments read" on public.fin_document_attachments;
drop policy if exists "fin_attachments insert" on public.fin_document_attachments;
drop policy if exists "fin_attachments delete" on public.fin_document_attachments;
-- the document subquery runs under the caller's own document policy: no document, no attachment
create policy "fin_attachments read" on public.fin_document_attachments for select to authenticated using (exists (select 1 from public.fin_documents d where d.id = document_id));
create policy "fin_attachments insert" on public.fin_document_attachments for insert to authenticated with check (
  public.fin_has_role(array['admin', 'finance_manager', 'employee']) and created_by = auth.uid()
  and exists (select 1 from public.fin_documents d where d.id = document_id)
  and (linked_document_id is null or exists (select 1 from public.fin_documents d2 where d2.id = linked_document_id))
  and (file_path is null or file_path like 'uploads/attachments/%'));
create policy "fin_attachments delete" on public.fin_document_attachments for delete to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or created_by = auth.uid());

create or replace function public.fin_attachment_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record := coalesce(new, old); mail text;
begin
  select email into mail from public.fin_members where user_id = auth.uid();
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
  values ('document', r.document_id::text, case when tg_op = 'INSERT' then 'attachment_added' else 'attachment_removed' end,
          jsonb_build_object('kind', r.kind, 'file_name', r.file_name, 'linked_document_id', r.linked_document_id), auth.uid(), coalesce(mail, 'agent'));
  return r;
end $$;
drop trigger if exists fin_attachment_audit on public.fin_document_attachments;
create trigger fin_attachment_audit after insert or delete on public.fin_document_attachments for each row execute function public.fin_attachment_audit();

-- a file is readable when its document is, or when it is an attachment of a document the caller can see
drop policy if exists "finance docs read" on storage.objects;
create policy "finance docs read" on storage.objects for select to authenticated
  using (bucket_id = 'finance-docs' and (
    exists (select 1 from public.fin_documents d where d.file_path = storage.objects.name)
    or exists (select 1 from public.fin_document_attachments a where a.file_path = storage.objects.name)
    or (owner = auth.uid() and public.fin_has_role(array['admin', 'finance_manager', 'employee']))
  ));
-- ===== the mail scan engine (docs/finance/SCAN-AND-COMPANIES-PLAN.md) =====
-- A scan job covers one mailbox and one period. The period is cut into week segments; each segment keeps where it stands
-- (the provider's page token, the last message) so a stop resumes at the same point. Every message gets one row in
-- fin_scan_items with what happened to it, so "not found" and "not checked" are never the same thing. A job is "done" only
-- after a completeness pass over the same period found nothing left; otherwise it ends "incomplete".
create table if not exists public.fin_scan_jobs (
  id uuid primary key default gen_random_uuid(),
  mailbox_id uuid not null references public.fin_mailboxes(id) on delete cascade,
  date_from date not null,
  date_to date not null,
  tz text not null default 'Asia/Jerusalem',
  include_sent boolean not null default false,
  phase text not null default 'scan',
  status text not null default 'queued',
  requested_by uuid,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  error text,
  report jsonb not null default '{}'::jsonb
);
alter table public.fin_scan_jobs drop constraint if exists fin_scan_jobs_status_check;
alter table public.fin_scan_jobs add constraint fin_scan_jobs_status_check check (status in ('queued', 'running', 'paused', 'done', 'incomplete', 'failed', 'cancelled'));
alter table public.fin_scan_jobs drop constraint if exists fin_scan_jobs_phase_check;
alter table public.fin_scan_jobs add constraint fin_scan_jobs_phase_check check (phase in ('scan', 'verify'));
create index if not exists fin_scan_jobs_mailbox on public.fin_scan_jobs (mailbox_id, created_at desc);

create table if not exists public.fin_scan_segments (
  id uuid primary key default gen_random_uuid(),
  job_id uuid not null references public.fin_scan_jobs(id) on delete cascade,
  mailbox_id uuid not null references public.fin_mailboxes(id) on delete cascade,
  phase text not null default 'scan',
  seq int not null,
  t_from timestamptz not null,
  t_to timestamptz not null,
  status text not null default 'pending',
  page_token text,
  pages int not null default 0,
  listed int not null default 0,
  processed int not null default 0,
  failed int not null default 0,
  unreadable int not null default 0,
  kept int not null default 0,
  skipped int not null default 0,
  duplicates int not null default 0,
  missed int not null default 0,
  already int not null default 0,
  last_message_id text,
  last_message_at timestamptz,
  attempts int not null default 0,
  next_try_at timestamptz,
  locked_until timestamptz,
  error text,
  updated_at timestamptz not null default now()
);
alter table public.fin_scan_segments drop constraint if exists fin_scan_segments_status_check;
alter table public.fin_scan_segments add constraint fin_scan_segments_status_check check (status in ('pending', 'running', 'done', 'failed', 'retry'));
alter table public.fin_scan_segments add column if not exists already int not null default 0;   -- checked before (regular sync or an earlier job)
create index if not exists fin_scan_segments_job on public.fin_scan_segments (job_id, phase, seq);
create index if not exists fin_scan_segments_queue on public.fin_scan_segments (status, next_try_at);

create table if not exists public.fin_scan_items (
  mailbox_id uuid not null references public.fin_mailboxes(id) on delete cascade,
  message_id text not null,
  segment_id uuid references public.fin_scan_segments(id) on delete set null,
  status text not null,
  attempts int not null default 1,
  error text,
  files int not null default 0,
  kept int not null default 0,
  skipped int not null default 0,
  subject text,
  email_from text,
  email_date timestamptz,
  at timestamptz not null default now(),
  primary key (mailbox_id, message_id)
);
alter table public.fin_scan_items drop constraint if exists fin_scan_items_status_check;
alter table public.fin_scan_items add constraint fin_scan_items_status_check check (status in ('done', 'failed', 'unreadable', 'accepted'));
create index if not exists fin_scan_items_problems on public.fin_scan_items (mailbox_id, status) where status in ('failed', 'unreadable');

alter table public.fin_scan_jobs enable row level security;
alter table public.fin_scan_segments enable row level security;
alter table public.fin_scan_items enable row level security;
revoke all on public.fin_scan_jobs, public.fin_scan_segments, public.fin_scan_items from anon;
revoke insert, update, delete on public.fin_scan_jobs, public.fin_scan_segments, public.fin_scan_items from authenticated;
grant select on public.fin_scan_jobs, public.fin_scan_segments, public.fin_scan_items to authenticated;
drop policy if exists "fin_scan_jobs read" on public.fin_scan_jobs;
create policy "fin_scan_jobs read" on public.fin_scan_jobs for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or mailbox_id in (select id from public.fin_mailboxes where connected_by = auth.uid()));
drop policy if exists "fin_scan_segments read" on public.fin_scan_segments;
create policy "fin_scan_segments read" on public.fin_scan_segments for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or mailbox_id in (select id from public.fin_mailboxes where connected_by = auth.uid()));
drop policy if exists "fin_scan_items read" on public.fin_scan_items;
create policy "fin_scan_items read" on public.fin_scan_items for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) or mailbox_id in (select id from public.fin_mailboxes where connected_by = auth.uid()));

-- the next segment to work on, taken under a lease so two runs never work on the same segment (SKIP LOCKED).
-- A segment whose lease ran out (the function died half way) is taken again and resumes from its checkpoint.
-- p_skip: mailboxes already served in this run, so several mailboxes advance side by side.
create or replace function public.fin_scan_claim(p_skip uuid[] default '{}', p_lease_seconds int default 90)
returns setof public.fin_scan_segments language plpgsql security definer set search_path = public as $$
declare sid uuid;
begin
  select s.id into sid from public.fin_scan_segments s join public.fin_scan_jobs j on j.id = s.job_id
   where j.status in ('queued', 'running') and s.phase = j.phase and not (s.mailbox_id = any(coalesce(p_skip, '{}')))
     and ((s.status in ('pending', 'retry') and coalesce(s.next_try_at, now()) <= now()) or (s.status = 'running' and s.locked_until < now()))
   order by j.created_at, s.seq
   for update of s skip locked limit 1;
  if sid is null then return; end if;
  return query update public.fin_scan_segments set status = 'running', locked_until = now() + make_interval(secs => p_lease_seconds), updated_at = now()
   where id = sid returning *;
end $$;
revoke all on function public.fin_scan_claim(uuid[], int) from public, anon, authenticated;
grant execute on function public.fin_scan_claim(uuid[], int) to service_role;

-- production: a run every minute, only while a scan has work (pg_cron + pg_net, installed on Supabase). The address and the
-- secret are read from Vault: select vault.create_secret('<CRON_SECRET from Vercel>', 'finance_tick_secret');
-- select vault.create_secret('https://www.kurkoos-group.co.il/api/finance', 'finance_tick_url');
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'net') and exists (select 1 from pg_namespace where nspname = 'vault') then
    execute $f$
      create or replace function public.fin_scan_kick() returns void language plpgsql security definer set search_path = public as $k$
      declare v_url text; v_secret text;
      begin
        if not exists (select 1 from public.fin_scan_segments s join public.fin_scan_jobs j on j.id = s.job_id
                        where j.status in ('queued', 'running') and s.phase = j.phase and s.status in ('pending', 'retry', 'running')
                          and coalesce(s.next_try_at, now()) <= now())
           and not public.fin_drive_has_work() then return; end if;
        select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'finance_tick_secret';
        select decrypted_secret into v_url from vault.decrypted_secrets where name = 'finance_tick_url';
        if v_secret is null or v_url is null then return; end if;
        perform net.http_get(url := v_url || '?action=scan-tick', headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret), timeout_milliseconds := 65000);
      end $k$
    $f$;
    execute 'revoke all on function public.fin_scan_kick() from public, anon, authenticated';
  end if;
  if exists (select 1 from pg_namespace where nspname = 'cron') and exists (select 1 from pg_proc where proname = 'fin_scan_kick') then
    perform cron.schedule('finance-scan-tick', '* * * * *', 'select public.fin_scan_kick()');
  end if;
  -- the minute run's secret is made here, inside the database, and never leaves it except as the run's header. The server
  -- checks it with fin_tick_ok (service role only), so nobody has to copy a secret by hand. The address is not secret.
  if exists (select 1 from pg_namespace where nspname = 'vault') then
    if not exists (select 1 from vault.secrets where name = 'finance_tick_secret') then
      perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'finance_tick_secret');
    end if;
    if not exists (select 1 from vault.secrets where name = 'finance_tick_url') then
      perform vault.create_secret('https://www.kurkoos-group.co.il/api/finance', 'finance_tick_url');
    end if;
    execute $f$
      create or replace function public.fin_tick_ok(p_token text) returns boolean language sql stable security definer set search_path = public as $t$
        select coalesce(length(p_token) >= 32 and p_token = (select decrypted_secret from vault.decrypted_secrets where name = 'finance_tick_secret'), false)
      $t$
    $f$;
    execute 'revoke all on function public.fin_tick_ok(text) from public, anon, authenticated';
    execute 'grant execute on function public.fin_tick_ok(text) to service_role';
  end if;
end $$;

notify pgrst, 'reload schema';

-- ============================================================
-- v13 (2026-11-10): the Google Drive archive (docs/finance/DRIVE-ARCHIVE-PLAN.md)
-- ============================================================
-- Every financial document gets one row per Drive connection in fin_drive_files, with where it stands. A document is
-- "organized" only when the file was read back from Drive with the same md5 (verified). Folders are kept by their Drive id
-- in fin_drive_folders, never looked up by name alone. Nothing here deletes a file in Drive.
alter table public.fin_cloud_targets add column if not exists root_folder_id text;
alter table public.fin_cloud_targets add column if not exists root_name text not null default 'ארכיון מסמכים עסקי';
alter table public.fin_cloud_targets add column if not exists by_kind boolean not null default false;     -- a subfolder per document type
alter table public.fin_cloud_targets add column if not exists auto boolean not null default true;         -- every new document goes up by itself
alter table public.fin_cloud_targets add column if not exists last_reconcile_at timestamptz;
alter table public.fin_cloud_targets add column if not exists last_reconcile jsonb;

create table if not exists public.fin_drive_folders (
  target_id uuid not null references public.fin_cloud_targets(id) on delete cascade,
  key text not null,                 -- root | b:<business id or none> | b:<id>/2026 | b:<id>/2026/11 | b:<id>/2026/11/k:<kind>
  name text not null,
  drive_folder_id text not null,
  created_at timestamptz not null default now(),
  primary key (target_id, key)
);
create table if not exists public.fin_drive_files (
  target_id uuid not null references public.fin_cloud_targets(id) on delete cascade,
  document_id uuid not null references public.fin_documents(id) on delete cascade,
  business_id uuid references public.fin_businesses(id) on delete set null,
  status text not null default 'queued',
  drive_file_id text,
  drive_folder_id text,
  folder_key text,
  folder_path text,
  original_name text,
  organized_name text,
  file_sha256 text,
  file_md5 text,
  web_link text,
  duplicate_of uuid references public.fin_documents(id) on delete set null,
  attempts int not null default 0,
  next_try_at timestamptz,
  locked_until timestamptz,
  uploaded_at timestamptz,
  verified_at timestamptz,
  verify_status text,
  last_sync_at timestamptz,
  error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (target_id, document_id)
);
alter table public.fin_drive_files drop constraint if exists fin_drive_files_status_check;
alter table public.fin_drive_files add constraint fin_drive_files_status_check check (status in ('queued', 'uploading', 'uploaded', 'verified', 'failed', 'duplicate', 'needs_review', 'withdrawn'));
alter table public.fin_drive_files add column if not exists name_override text;   -- a name a person gave; kept on every later run
create index if not exists fin_drive_files_queue on public.fin_drive_files (target_id, status, next_try_at);
create index if not exists fin_drive_files_drive on public.fin_drive_files (drive_file_id) where drive_file_id is not null;
create table if not exists public.fin_drive_events (
  id bigint generated always as identity primary key,
  target_id uuid references public.fin_cloud_targets(id) on delete cascade,
  document_id uuid references public.fin_documents(id) on delete cascade,
  action text not null,              -- folder_created | uploaded | verified | renamed | moved | retry | failed | missing | requeued | duplicate
  detail jsonb,
  user_id uuid,
  user_email text,
  at timestamptz not null default now()
);
create index if not exists fin_drive_events_doc on public.fin_drive_events (document_id, at desc);

alter table public.fin_drive_folders enable row level security;
alter table public.fin_drive_files enable row level security;
alter table public.fin_drive_events enable row level security;
revoke all on public.fin_drive_folders, public.fin_drive_files, public.fin_drive_events from anon;
revoke insert, update, delete on public.fin_drive_folders, public.fin_drive_files, public.fin_drive_events from authenticated;
grant select on public.fin_drive_folders, public.fin_drive_files, public.fin_drive_events to authenticated;
drop policy if exists "fin_drive_folders read" on public.fin_drive_folders;
create policy "fin_drive_folders read" on public.fin_drive_folders for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
drop policy if exists "fin_drive_files read" on public.fin_drive_files;
create policy "fin_drive_files read" on public.fin_drive_files for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']) and public.fin_business_ok(business_id));
drop policy if exists "fin_drive_events read" on public.fin_drive_events;
create policy "fin_drive_events read" on public.fin_drive_events for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));

-- what was copied before this version is not lost: it becomes an "uploaded" row and is verified on the next run
insert into public.fin_drive_files (target_id, document_id, business_id, status, drive_file_id, folder_path, organized_name, web_link, uploaded_at)
select s.target_id, s.document_id, d.business_id, 'uploaded', s.remote_id, s.path, s.file_name, s.web_link, s.at
from public.fin_cloud_synced s join public.fin_cloud_targets t on t.id = s.target_id and t.provider = 'gdrive'
join public.fin_documents d on d.id = s.document_id
where s.remote_id is not null
on conflict do nothing;

-- what belongs in the archive: a tax invoice, invoice-receipt, receipt, credit note or payment demand that was read: a PDF,
-- an image, or an email that is itself the receipt (it goes up as a PDF). Not a quote, an order or a payment confirmation,
-- not "other".
create or replace function public.fin_drive_eligible(p_status text, p_type text, p_mime text, p_path text)
returns boolean language sql immutable set search_path = '' as $$
  select p_path is not null and p_status in ('review', 'approved', 'sent', 'duplicate')
     and p_type in ('invoice', 'invoice_receipt', 'receipt', 'credit', 'supplier_bill')
     and (p_mime = 'application/pdf' or p_mime like 'image/%' or p_mime like 'text/%');   -- an email that is itself the receipt goes up as a PDF
$$;

-- every document the archive should hold gets its row: the ones that were read (in review or approved), and duplicates as
-- "duplicate" pointing at the original. Rejected, failed and still-processing documents wait.
create or replace function public.fin_drive_enqueue(p_target uuid)
returns int language sql volatile security definer set search_path = '' as $$
  with ins as (
    insert into public.fin_drive_files (target_id, document_id, business_id, status, original_name, file_sha256, duplicate_of)
    select t.id, d.id, d.business_id, case when d.status = 'duplicate' then 'duplicate' else 'queued' end, d.file_name, d.file_hash, d.duplicate_of
    from public.fin_documents d, public.fin_cloud_targets t
    where t.id = p_target and t.provider = 'gdrive' and t.status <> 'revoked'
      and public.fin_drive_eligible(d.status, d.doc_type, d.file_mime, d.file_path)
      and (t.business_id is null or d.business_id = t.business_id)
    on conflict do nothing
    returning 1)
  select count(*)::int from ins;
$$;
revoke all on function public.fin_drive_enqueue(uuid) from public, anon, authenticated;
grant execute on function public.fin_drive_enqueue(uuid) to service_role;

-- the next files to upload, under a lease (SKIP LOCKED: two runs never take the same document). A lease that ran out (the
-- function died in the middle) is taken again; the upload looks for the file by its document id first, so no second copy.
create or replace function public.fin_drive_claim(p_target uuid, p_limit int default 20, p_lease_seconds int default 120)
returns setof public.fin_drive_files language plpgsql volatile security definer set search_path = '' as $$
begin
  return query
  with c as (
    select f.target_id, f.document_id from public.fin_drive_files f
    where f.target_id = p_target
      and ((f.status = 'queued' and coalesce(f.next_try_at, now()) <= now())
        or (f.status in ('uploading', 'uploaded') and coalesce(f.locked_until, now()) <= now()))
    order by f.attempts, f.created_at
    for update skip locked limit greatest(1, least(p_limit, 200)))
  update public.fin_drive_files f set status = 'uploading', locked_until = now() + make_interval(secs => p_lease_seconds), updated_at = now()
  from c where f.target_id = c.target_id and f.document_id = c.document_id
  returning f.*;
end $$;
revoke all on function public.fin_drive_claim(uuid, int, int) from public, anon, authenticated;
grant execute on function public.fin_drive_claim(uuid, int, int) to service_role;

-- a correction in the system (company, supplier, type, number, date, amount, status) sends the document's copy back to the
-- queue: the next run renames or moves the archive's own file. Files a person made in Drive are never touched.
create or replace function public.fin_drive_doc_changed() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.business_id, new.supplier_id, new.supplier_name, new.doc_type, new.doc_number, new.issue_date, new.total_amount, new.currency, new.status, new.accounting_period, new.file_mime)
     is distinct from (old.business_id, old.supplier_id, old.supplier_name, old.doc_type, old.doc_number, old.issue_date, old.total_amount, old.currency, old.status, old.accounting_period, old.file_mime) then
    update public.fin_drive_files set status = 'queued', next_try_at = null, attempts = 0, business_id = new.business_id, updated_at = now()
     where document_id = new.id and status in ('verified', 'uploaded', 'failed', 'duplicate', 'needs_review', 'withdrawn');
  end if;
  return new;
end $$;
drop trigger if exists fin_drive_doc_changed on public.fin_documents;
create trigger fin_drive_doc_changed after update on public.fin_documents for each row execute function public.fin_drive_doc_changed();
revoke all on function public.fin_drive_doc_changed() from public, anon, authenticated;

-- does the minute run have archive work (new documents not queued yet, or rows due)?
create or replace function public.fin_drive_has_work()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fin_cloud_targets t where t.provider = 'gdrive' and t.status = 'active' and t.enabled and t.auto and (
    exists (select 1 from public.fin_drive_files f where f.target_id = t.id and ((f.status = 'queued' and coalesce(f.next_try_at, now()) <= now()) or (f.status in ('uploading', 'uploaded') and coalesce(f.locked_until, now()) <= now())))
    or exists (select 1 from public.fin_documents d where public.fin_drive_eligible(d.status, d.doc_type, d.file_mime, d.file_path)
               and (t.business_id is null or d.business_id = t.business_id)
               and not exists (select 1 from public.fin_drive_files f where f.target_id = t.id and f.document_id = d.id))));
$$;
revoke all on function public.fin_drive_has_work() from public, anon, authenticated;
grant execute on function public.fin_drive_has_work() to service_role;

notify pgrst, 'reload schema';

-- ============================================================
-- v13.1 (2026-11-10): the reconciliation agent (docs/finance/DRIVE-ARCHIVE-PLAN.md §5)
-- ============================================================
-- One reconciliation compares the whole archive with Drive in three resumable stages: list (every page of Drive, with its page
-- token as the checkpoint, into fin_drive_seen), compare (every row against what Drive really holds), repair (missing files
-- restored from our storage, wrong folder or name corrected, each one verified again). It is "completed" only when nothing is
-- left; otherwise "completed_with_issues" with the exact list. It runs at night, on every (re)connection, on the button, and
-- after a sync that uploaded files.
alter table public.fin_drive_files add column if not exists excluded boolean not null default false;   -- a person took it out
alter table public.fin_cloud_targets add column if not exists auto_correct boolean not null default true;   -- the archive's own files: wrong folder or name is corrected without asking
alter table public.fin_drive_files add column if not exists rendition_path text;   -- the PDF made from an email-body receipt, in our storage
alter table public.fin_drive_files add column if not exists repair text;                               -- missing | trashed | wrong_folder | wrong_name | changed

create table if not exists public.fin_drive_reconciles (
  id uuid primary key default gen_random_uuid(),
  target_id uuid not null references public.fin_cloud_targets(id) on delete cascade,
  trigger text not null default 'manual',          -- night | connect | manual | after_sync
  status text not null default 'running',
  phase text not null default 'list',
  page_token text,
  pages int not null default 0,
  listed int not null default 0,
  report jsonb not null default '{}'::jsonb,
  error text,
  requested_by uuid,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);
alter table public.fin_drive_reconciles drop constraint if exists fin_drive_reconciles_status_check;
alter table public.fin_drive_reconciles add constraint fin_drive_reconciles_status_check check (status in ('running', 'completed', 'completed_with_issues', 'failed', 'cancelled'));
alter table public.fin_drive_reconciles drop constraint if exists fin_drive_reconciles_phase_check;
alter table public.fin_drive_reconciles add constraint fin_drive_reconciles_phase_check check (phase in ('list', 'compare', 'repair', 'done'));
create unique index if not exists fin_drive_reconciles_one_running on public.fin_drive_reconciles (target_id) where status = 'running';
create index if not exists fin_drive_reconciles_target on public.fin_drive_reconciles (target_id, started_at desc);

create table if not exists public.fin_drive_seen (
  reconcile_id uuid not null references public.fin_drive_reconciles(id) on delete cascade,
  drive_file_id text not null,
  document_id uuid,
  name text,
  parent text,
  size bigint,
  md5 text,
  mime text,
  trashed boolean not null default false,
  primary key (reconcile_id, drive_file_id)
);
create index if not exists fin_drive_seen_doc on public.fin_drive_seen (reconcile_id, document_id);

create table if not exists public.fin_drive_repairs (
  reconcile_id uuid not null references public.fin_drive_reconciles(id) on delete cascade,
  document_id uuid not null references public.fin_documents(id) on delete cascade,
  kind text not null,                               -- missing | trashed | wrong_folder | wrong_name | changed | no_source
  outcome text not null default 'pending',          -- pending | restored | corrected | failed | attention
  detail jsonb,
  at timestamptz not null default now(),
  primary key (reconcile_id, document_id)
);

alter table public.fin_drive_reconciles enable row level security;
alter table public.fin_drive_seen enable row level security;
alter table public.fin_drive_repairs enable row level security;
revoke all on public.fin_drive_reconciles, public.fin_drive_seen, public.fin_drive_repairs from anon;
revoke insert, update, delete on public.fin_drive_reconciles, public.fin_drive_seen, public.fin_drive_repairs from authenticated;
grant select on public.fin_drive_reconciles, public.fin_drive_repairs to authenticated;
revoke select on public.fin_drive_seen from authenticated;
drop policy if exists "fin_drive_reconciles read" on public.fin_drive_reconciles;
create policy "fin_drive_reconciles read" on public.fin_drive_reconciles for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));
drop policy if exists "fin_drive_repairs read" on public.fin_drive_repairs;
create policy "fin_drive_repairs read" on public.fin_drive_repairs for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager']));

-- the minute run also wakes for a reconciliation in progress (and for a paused connection, never)
create or replace function public.fin_drive_has_work()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.fin_cloud_targets t
    where t.provider = 'gdrive' and t.status = 'active' and t.enabled and (
      exists (select 1 from public.fin_drive_reconciles r where r.target_id = t.id and r.status = 'running')
      or (t.auto and (
        exists (select 1 from public.fin_drive_files f where f.target_id = t.id and ((f.status = 'queued' and coalesce(f.next_try_at, now()) <= now()) or (f.status in ('uploading', 'uploaded') and coalesce(f.locked_until, now()) <= now())))
        or exists (select 1 from public.fin_documents d where public.fin_drive_eligible(d.status, d.doc_type, d.file_mime, d.file_path)
                   and (t.business_id is null or d.business_id = t.business_id)
                   and not exists (select 1 from public.fin_drive_files f where f.target_id = t.id and f.document_id = d.id))))));
$$;
revoke all on function public.fin_drive_has_work() from public, anon, authenticated;
grant execute on function public.fin_drive_has_work() to service_role;

notify pgrst, 'reload schema';

-- ============================================================
-- v14 (2026-11-10): fixed (recurring) expenses
-- ============================================================
-- A fixed expense is a supplier whose invoice comes again and again (rent, electricity, software). A person marks one
-- document as fixed; from then on every document of that supplier (for that company) is classified as that fixed expense by
-- itself, the moment it is read. The screen shows what each one costs a month and a year, and which one did not arrive yet.
create table if not exists public.fin_recurring (
  id uuid primary key default gen_random_uuid(),
  business_id uuid references public.fin_businesses(id) on delete cascade,
  supplier_id uuid references public.fin_suppliers(id) on delete cascade,
  supplier_key text not null,                      -- the supplier's name, lower case, for documents without a supplier record
  label text not null,
  expected_amount numeric(14, 2),
  active boolean not null default true,
  source text not null default 'manual',            -- manual | suggested
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index if not exists fin_recurring_uq on public.fin_recurring (supplier_key, coalesce(business_id, '00000000-0000-0000-0000-000000000000'::uuid));
alter table public.fin_documents add column if not exists recurring_id uuid references public.fin_recurring(id) on delete set null;
alter table public.fin_documents add column if not exists recurring_off boolean not null default false;   -- a person said: this one is not part of the fixed expense
create index if not exists fin_documents_recurring on public.fin_documents (recurring_id) where recurring_id is not null;

alter table public.fin_recurring enable row level security;
revoke all on public.fin_recurring from anon;
revoke insert, update, delete on public.fin_recurring from authenticated;
grant select on public.fin_recurring to authenticated;
drop policy if exists "fin_recurring read" on public.fin_recurring;
create policy "fin_recurring read" on public.fin_recurring for select to authenticated using (public.fin_has_role(array['admin', 'finance_manager', 'accountant']) and public.fin_business_ok(business_id));

create or replace function public.fin_supplier_key(p_name text) returns text language sql immutable set search_path = '' as $$
  select lower(regexp_replace(trim(coalesce(p_name, '')), '\s+', ' ', 'g'));
$$;

-- a new or corrected document of a supplier that is a fixed expense is classified by itself
create or replace function public.fin_documents_recurring() returns trigger language plpgsql security definer set search_path = '' as $$
declare rid uuid;
begin
  if new.recurring_off or coalesce(new.supplier_name, '') = '' then
    if new.recurring_off then new.recurring_id := null; end if;
    return new;
  end if;
  if tg_op = 'UPDATE' and new.recurring_id is not null
     and new.supplier_id is not distinct from old.supplier_id and new.supplier_name is not distinct from old.supplier_name and new.business_id is not distinct from old.business_id then
    return new;
  end if;
  select r.id into rid from public.fin_recurring r
   where r.active and (r.business_id is null or r.business_id = new.business_id)
     and ((new.supplier_id is not null and r.supplier_id = new.supplier_id) or r.supplier_key = public.fin_supplier_key(new.supplier_name))
   order by (r.business_id is not null) desc limit 1;
  new.recurring_id := rid;
  return new;
end $$;
drop trigger if exists fin_documents_recurring on public.fin_documents;
create trigger fin_documents_recurring before insert or update of supplier_id, supplier_name, business_id, recurring_off on public.fin_documents
  for each row execute function public.fin_documents_recurring();
revoke all on function public.fin_documents_recurring() from public, anon, authenticated;

-- "this is a fixed expense" on one document: the supplier (for that company) becomes a fixed expense, and all its documents,
-- past and future, are classified. p_on = false: only this document leaves it. Returns the fixed expense.
create or replace function public.fin_recurring_mark(p_document uuid, p_on boolean default true)
returns public.fin_recurring language plpgsql security definer set search_path = '' as $$
declare d public.fin_documents; r public.fin_recurring;
begin
  if not public.fin_has_role(array['admin', 'finance_manager']) then raise exception 'FORBIDDEN'; end if;
  select * into d from public.fin_documents where id = p_document;
  if d.id is null or not public.fin_business_ok(d.business_id) then raise exception 'NOT_FOUND'; end if;
  if not p_on then
    update public.fin_documents set recurring_off = true where id = d.id;
    return null;
  end if;
  if coalesce(d.supplier_name, '') = '' then raise exception 'NO_SUPPLIER: fill in the supplier first'; end if;
  insert into public.fin_recurring (business_id, supplier_id, supplier_key, label, expected_amount, created_by)
  values (d.business_id, d.supplier_id, public.fin_supplier_key(d.supplier_name), d.supplier_name, abs(d.total_amount), auth.uid())
  on conflict (supplier_key, coalesce(business_id, '00000000-0000-0000-0000-000000000000'::uuid))
  do update set active = true, supplier_id = coalesce(excluded.supplier_id, public.fin_recurring.supplier_id), updated_at = now()
  returning * into r;
  update public.fin_documents set recurring_off = false where id = d.id and recurring_off;
  update public.fin_documents x set recurring_id = r.id
   where not x.recurring_off and x.recurring_id is distinct from r.id and x.business_id is not distinct from r.business_id
     and ((r.supplier_id is not null and x.supplier_id = r.supplier_id) or public.fin_supplier_key(x.supplier_name) = r.supplier_key);
  insert into public.fin_audit (entity, entity_id, action, changes, user_id, user_email)
  values ('recurring', r.id::text, 'marked_fixed', jsonb_build_object('supplier', r.label, 'document', d.id), auth.uid(), (select email from public.fin_members where user_id = auth.uid()));
  return r;
end $$;
revoke all on function public.fin_recurring_mark(uuid, boolean) from public, anon;
grant execute on function public.fin_recurring_mark(uuid, boolean) to authenticated;

-- stop or rename a fixed expense, or set what it should cost. Stopping keeps the history: the documents stay, unmarked.
create or replace function public.fin_recurring_set(p_id uuid, p_active boolean default null, p_label text default null, p_expected numeric default null)
returns public.fin_recurring language plpgsql security definer set search_path = '' as $$
declare r public.fin_recurring;
begin
  if not public.fin_has_role(array['admin', 'finance_manager']) then raise exception 'FORBIDDEN'; end if;
  update public.fin_recurring set active = coalesce(p_active, active), label = coalesce(nullif(trim(p_label), ''), label), expected_amount = coalesce(p_expected, expected_amount), updated_at = now()
   where id = p_id and public.fin_business_ok(business_id) returning * into r;
  if r.id is null then raise exception 'NOT_FOUND'; end if;
  if p_active = false then update public.fin_documents set recurring_id = null where recurring_id = r.id; end if;
  if p_active = true then
    update public.fin_documents x set recurring_id = r.id
     where not x.recurring_off and x.recurring_id is null and x.business_id is not distinct from r.business_id
       and ((r.supplier_id is not null and x.supplier_id = r.supplier_id) or public.fin_supplier_key(x.supplier_name) = r.supplier_key);
  end if;
  return r;
end $$;
revoke all on function public.fin_recurring_set(uuid, boolean, text, numeric) from public, anon;
grant execute on function public.fin_recurring_set(uuid, boolean, text, numeric) to authenticated;

notify pgrst, 'reload schema';

-- ============================================================
-- v15 (2026-11-10): new mail is collected once a day, in the night run
-- ============================================================
-- The owner decided: one collection of new mail a day, at night. An hourly job that an earlier version of this file added
-- is removed here if it exists. (History for a new mailbox does not wait for the night: it starts when the mailbox connects.)
do $$ begin
  -- nested: a condition that names cron.job is planned whole, and fails where pg_cron is not installed
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    if exists (select 1 from cron.job where jobname = 'finance-mail-sync') then perform cron.unschedule('finance-mail-sync'); end if;
  end if;
end $$;
drop function if exists public.fin_mail_kick();

notify pgrst, 'reload schema';

-- ============================================================
-- v16 (2026-11-15): the minute run also wakes every five minutes, for WhatsApp
-- ============================================================
-- A WhatsApp delivery can be lost (a hidden sender id, the system that passes messages on was down). The server reads the
-- provider's journal and takes in what never arrived (server/finance/whatsapp.js catchUp), but the minute run only called
-- the server while a mail scan or the Drive archive had work. Now it also calls every fifth minute: 288 calls a day,
-- each a few hundred milliseconds when there is nothing to do.
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'net') and exists (select 1 from pg_namespace where nspname = 'vault') then
    execute $f$
      create or replace function public.fin_scan_kick() returns void language plpgsql security definer set search_path = public as $k$
      declare v_url text; v_secret text;
      begin
        if not exists (select 1 from public.fin_scan_segments s join public.fin_scan_jobs j on j.id = s.job_id
                        where j.status in ('queued', 'running') and s.phase = j.phase and s.status in ('pending', 'retry', 'running')
                          and coalesce(s.next_try_at, now()) <= now())
           and not public.fin_drive_has_work()
           and extract(minute from now())::int % 5 <> 0 then return; end if;
        select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'finance_tick_secret';
        select decrypted_secret into v_url from vault.decrypted_secrets where name = 'finance_tick_url';
        if v_secret is null or v_url is null then return; end if;
        perform net.http_get(url := v_url || '?action=scan-tick', headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret), timeout_milliseconds := 65000);
      end $k$
    $f$;
    execute 'revoke all on function public.fin_scan_kick() from public, anon, authenticated';
  end if;
end $$;


-- The one-minute mail watch (owner, 2026-12-25: an email sent to a connected mailbox is in the system a minute later). pg_cron calls
-- /api/finance?action=mail-watch every minute with the scan engine's Vault secret; the server asks Gmail for messages of the last hour it
-- has not seen and writes nothing while there are none (server/finance/agents.js mailWatchTick).
do $$ begin
  if exists (select 1 from pg_namespace where nspname = 'net') and exists (select 1 from pg_namespace where nspname = 'vault') then
    execute $f$
      create or replace function public.fin_mail_watch_kick() returns void language plpgsql security definer set search_path = public as $k$
      declare v_url text; v_secret text;
      begin
        select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'finance_tick_secret';
        select decrypted_secret into v_url from vault.decrypted_secrets where name = 'finance_tick_url';
        if v_secret is null or v_url is null then return; end if;
        perform net.http_get(url := v_url || '?action=mail-watch', headers := jsonb_build_object('Authorization', 'Bearer ' || v_secret), timeout_milliseconds := 65000);
      end $k$
    $f$;
    execute 'revoke all on function public.fin_mail_watch_kick() from public, anon, authenticated';
  end if;
  if exists (select 1 from pg_namespace where nspname = 'cron') and exists (select 1 from pg_proc where proname = 'fin_mail_watch_kick') then
    perform cron.schedule('finance-mail-watch', '* * * * *', 'select public.fin_mail_watch_kick()');
  end if;
end $$;
