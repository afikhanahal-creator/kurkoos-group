-- Project budgets (bud_*): projects, categories, suppliers, units, budget lines, expenses, reminders, share links,
-- locked budgets (baselines), forecasts, construction stages and the history of changes.
--
-- Runs on the Kurkoos Supabase project (kurkoos-cms), next to the site, finance (fin_*) and quotes (quote_*) tables.
-- Needs supabase/site_staff.sql (public.is_site_staff).
-- Run it in the Supabase SQL editor. Safe to run again: nothing is dropped except policies, which are recreated.
--
-- Access: only people in public.site_staff. Visitors, and finance-only members, see nothing.
-- Share links are read by the server only (service role), by the SHA-256 of their token.

create table if not exists public.bud_projects (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 0),
  address text not null default '',
  budget numeric(14,2) not null default 0 check (budget >= 0),
  budget_vat text not null default 'excl' check (budget_vat in ('incl', 'excl')),
  contingency_pct numeric(5,2) not null default 0 check (contingency_pct between 0 and 100),
  status text not null default 'active' check (status in ('active', 'completed', 'archived')),
  start_date date,
  end_date date,
  notes text not null default '',
  legacy_id text unique,
  created_at timestamptz not null default now()
);

create table if not exists public.bud_categories (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  group_name text not null default 'שונות',
  sort int not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.bud_suppliers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) > 0),
  phone text not null default '',
  email text not null default '',
  vat_id text not null default '',
  notes text not null default '',
  fin_supplier_id uuid,          -- the same supplier in the finance system, when it was brought from there
  created_at timestamptz not null default now()
);

create table if not exists public.bud_units (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.bud_projects (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  quantity int not null default 1 check (quantity >= 1),
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- one line = a category's budget in a project. With a unit, the amount is for ONE unit and counts times its quantity.
create table if not exists public.bud_lines (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.bud_projects (id) on delete cascade,
  category_id uuid not null references public.bud_categories (id) on delete restrict,
  unit_id uuid references public.bud_units (id) on delete cascade,
  supplier_id uuid references public.bud_suppliers (id) on delete set null,
  amount numeric(14,2) not null check (amount >= 0),
  planned_date date,
  notes text not null default '',
  created_at timestamptz not null default now()
);

create table if not exists public.bud_expenses (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.bud_projects (id) on delete cascade,
  category_id uuid not null references public.bud_categories (id) on delete restrict,
  unit_id uuid references public.bud_units (id) on delete set null,
  supplier_id uuid references public.bud_suppliers (id) on delete set null,
  net numeric(14,2) not null,
  vat numeric(14,2) not null default 0,
  gross numeric(14,2) not null,
  vat_rate numeric(5,2) not null default 18 check (vat_rate between 0 and 100),
  date date not null,
  due_date date,
  status text not null default 'pending' check (status in ('pending', 'paid')),
  paid_date date,
  notes text not null default '',
  doc_path text not null default '',
  doc_url text not null default '' check (doc_url = '' or doc_url ~* '^https?://'),
  wa_remind boolean not null default false,
  remind_days int[] not null default '{0}',
  split_group uuid,                -- rows that were one expense, divided between units
  series_group uuid,               -- instalments of the same order
  fin_document_id uuid,            -- the invoice in the finance system this expense came from
  legacy_id text unique,
  created_at timestamptz not null default now(),
  constraint bud_expenses_vat_adds_up check (abs(net + vat - gross) < 0.011)
);
create index if not exists bud_lines_project on public.bud_lines (project_id);
create index if not exists bud_units_project on public.bud_units (project_id);
create index if not exists bud_expenses_project on public.bud_expenses (project_id, date desc);
create index if not exists bud_expenses_due on public.bud_expenses (due_date) where status = 'pending';

-- an invoice of the finance system is counted once (parts of a divided one share it)
create unique index if not exists bud_expenses_fin_once on public.bud_expenses (fin_document_id) where split_group is null;

create table if not exists public.bud_reminders (
  id uuid primary key default gen_random_uuid(),
  project_id uuid references public.bud_projects (id) on delete cascade,
  title text not null check (length(trim(title)) > 0),
  remind_on date not null,
  wa boolean not null default true,
  done boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.bud_settings (
  id int primary key default 1 check (id = 1),
  recipients text[] not null default '{}',
  wa_enabled boolean not null default false,
  wa_overrun boolean not null default true,
  near_pct int not null default 85 check (near_pct between 50 and 100),
  auto_mark_paid boolean not null default false
);
insert into public.bud_settings (id) values (1) on conflict do nothing;

create table if not exists public.bud_shares (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.bud_projects (id) on delete cascade,
  token_hash text not null unique,
  label text not null default '',
  show_payments boolean not null default false,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

-- what was already sent on WhatsApp, so nothing is sent twice
create table if not exists public.bud_sent (
  key text primary key,
  sent_at timestamptz not null default now()
);

-- ---------- control: the locked budget, the forecast, the construction stages, the history ----------
alter table public.bud_projects add column if not exists final_cost numeric(14,2) check (final_cost >= 0);  -- the manager's own estimate of the whole cost; null = added up from the categories
alter table public.bud_projects add column if not exists near_pct int check (near_pct between 1 and 100);   -- null = the general setting
alter table public.bud_projects add column if not exists low_pct numeric(5,2) not null default 5 check (low_pct between 0 and 100);    -- optimistic: the work that is left costs this much less
alter table public.bud_projects add column if not exists high_pct numeric(5,2) not null default 10 check (high_pct between 0 and 500); -- conservative: this much more

alter table public.bud_lines add column if not exists title text not null default '';
alter table public.bud_lines add column if not exists qty numeric(14,3) check (qty >= 0);
alter table public.bud_lines add column if not exists uom text not null default '';
alter table public.bud_lines add column if not exists unit_price numeric(14,2) check (unit_price >= 0);

-- 'waiting' = recorded, nobody approved it yet. 'approved' + pending = a commitment. 'cancelled' = kept, counted nowhere.
alter table public.bud_expenses add column if not exists approval text not null default 'approved' check (approval in ('waiting', 'approved', 'cancelled'));
alter table public.bud_expenses add column if not exists invoice_no text not null default '';
alter table public.bud_expenses add column if not exists pay_method text not null default '';
alter table public.bud_expenses add column if not exists line_id uuid references public.bud_lines (id) on delete set null;
alter table public.bud_expenses add column if not exists merged_from jsonb;                                -- the rows this one was merged from, so a merge can be undone at any time
create index if not exists bud_expenses_line on public.bud_expenses (line_id) where line_id is not null;

alter table public.bud_suppliers add column if not exists trade text not null default '';
-- a supplier of the finance system is brought once, also when two people sync together
create unique index if not exists bud_suppliers_fin on public.bud_suppliers (fin_supplier_id) where fin_supplier_id is not null;

-- the approved budget, locked. A change is a new version with a reason; a version is never edited or deleted.
create table if not exists public.bud_baselines (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.bud_projects (id) on delete cascade,
  version int not null check (version >= 1),
  total numeric(14,2) not null check (total >= 0),
  budget_vat text not null check (budget_vat in ('incl', 'excl')),
  contingency_pct numeric(5,2) not null default 0,
  rows jsonb not null default '[]',         -- [{ category_id, name, amount }]
  reason text not null default '',
  created_by text default (auth.jwt() ->> 'email'),
  created_at timestamptz not null default now(),
  unique (project_id, version),
  constraint bud_baselines_reason check (version = 1 or length(trim(reason)) > 0)
);

-- what the manager knows about one category of one project: its expected final cost and its own alert threshold
create table if not exists public.bud_controls (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.bud_projects (id) on delete cascade,
  category_id uuid not null references public.bud_categories (id) on delete cascade,
  final_cost numeric(14,2) check (final_cost >= 0),
  near_pct int check (near_pct between 1 and 100),
  note text not null default '',
  created_at timestamptz not null default now(),
  unique (project_id, category_id)
);

create table if not exists public.bud_stages (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.bud_projects (id) on delete cascade,
  name text not null check (length(trim(name)) > 0),
  sort int not null default 0,
  weight numeric(7,2) not null default 1 check (weight >= 0),   -- its share of the whole construction
  progress numeric(5,2) not null default 0 check (progress between 0 and 100),
  planned_pct numeric(5,2) check (planned_pct between 0 and 100), -- null = by the dates
  planned_start date,
  planned_end date,
  actual_start date,
  actual_end date,
  budget numeric(14,2) check (budget >= 0),
  notes text not null default '',
  photos text[] not null default '{}',
  created_at timestamptz not null default now(),
  constraint bud_stages_dates check (planned_end is null or planned_start is null or planned_end >= planned_start)
);
create index if not exists bud_stages_project on public.bud_stages (project_id, sort);

-- who changed what and when. Written by triggers only; nobody can edit it.
create table if not exists public.bud_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor text,
  project_id uuid,
  table_name text not null,
  row_id uuid,
  action text not null,
  change jsonb
);
create index if not exists bud_log_project on public.bud_log (project_id, id desc);

create or replace function public.bud_track() returns trigger
language plpgsql security definer set search_path = '' as $$
declare o jsonb; n jsonb; d jsonb; r jsonb;
begin
  if coalesce(current_setting('bud.quiet', true), '') = '1' then return null; end if;
  if tg_op <> 'INSERT' then o := to_jsonb(old) - 'merged_from'; end if;
  if tg_op <> 'DELETE' then n := to_jsonb(new) - 'merged_from'; end if;
  r := coalesce(n, o);
  if tg_op = 'UPDATE' then
    select jsonb_object_agg(e.key, jsonb_build_array(o -> e.key, e.value)) into d from jsonb_each(n) e where o -> e.key is distinct from e.value;
    if d is null then return null; end if;
    d := d || jsonb_build_object('_row', jsonb_build_object('name', r -> 'name', 'category_id', r -> 'category_id', 'net', r -> 'net'));
  else d := r;
  end if;
  insert into public.bud_log (actor, project_id, table_name, row_id, action, change)
    values (auth.jwt() ->> 'email', (r ->> (case when tg_table_name = 'bud_projects' then 'id' else 'project_id' end))::uuid, tg_table_name, (r ->> 'id')::uuid, lower(tg_op), d);
  return null;
end $$;
revoke all on function public.bud_track() from public, anon, authenticated;

-- an expense stays on a budget line only while it is in the line's project and category
create or replace function public.bud_expense_line() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.line_id is not null and not exists (select 1 from public.bud_lines l where l.id = new.line_id and l.project_id = new.project_id and l.category_id = new.category_id) then new.line_id := null; end if;
  return new;
end $$;
drop trigger if exists bud_expense_line on public.bud_expenses;
create trigger bud_expense_line before insert or update on public.bud_expenses for each row execute function public.bud_expense_line();

do $$
declare t text;
begin
  foreach t in array array['bud_projects','bud_units','bud_lines','bud_expenses','bud_baselines','bud_controls','bud_stages'] loop
    execute format('drop trigger if exists bud_track on public.%I', t);
    execute format('create trigger bud_track after insert or update or delete on public.%I for each row execute function public.bud_track()', t);
  end loop;
end $$;

-- ---------- access ----------
do $$
declare t text;
begin
  foreach t in array array['bud_projects','bud_categories','bud_suppliers','bud_units','bud_lines','bud_expenses','bud_reminders','bud_settings','bud_shares','bud_sent','bud_controls','bud_stages','bud_baselines','bud_log'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated, service_role', t);
    execute format('drop policy if exists "budget staff" on public.%I', t);
    if t = 'bud_baselines' then  -- a locked budget can be added, never changed
      execute 'revoke update, delete, truncate on table public.bud_baselines from authenticated';
      execute 'drop policy if exists "budget staff add" on public.bud_baselines';
      execute 'create policy "budget staff add" on public.bud_baselines for insert to authenticated with check (public.is_site_staff())';
    elsif t = 'bud_log' then
      execute 'revoke insert, update, delete, truncate on table public.bud_log from authenticated';
    end if;
    if t in ('bud_sent', 'bud_baselines', 'bud_log') then
      execute format('create policy "budget staff" on public.%I for select to authenticated using (public.is_site_staff())', t);
    else
      execute format('create policy "budget staff" on public.%I for all to authenticated using (public.is_site_staff()) with check (public.is_site_staff())', t);
    end if;
  end loop;
end $$;

-- ---------- attached documents: a private bucket, 4 MB a file (the project's storage is limited) ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('budget-docs', 'budget-docs', false, 4194304, array['application/pdf','image/jpeg','image/png','image/webp'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "budget docs staff" on storage.objects;
create policy "budget docs staff" on storage.objects for all to authenticated
  using (bucket_id = 'budget-docs' and public.is_site_staff()) with check (bucket_id = 'budget-docs' and public.is_site_staff());

-- ---------- several changes in one step ----------
-- merge two categories or suppliers: everything moves, then the first one is deleted
create or replace function public.bud_merge(p_kind text, p_from uuid, p_into uuid) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if p_from = p_into then raise exception 'bad target'; end if;
  if p_kind = 'bud_categories' then
    if not exists (select 1 from public.bud_categories where id = p_into) then raise exception 'bad target'; end if;
    update public.bud_lines set category_id = p_into where category_id = p_from;
    update public.bud_expenses set category_id = p_into where category_id = p_from;
    delete from public.bud_controls c where category_id = p_from and exists (select 1 from public.bud_controls x where x.project_id = c.project_id and x.category_id = p_into);
    update public.bud_controls set category_id = p_into, final_cost = null where category_id = p_from;
    update public.bud_controls set final_cost = null where category_id = p_into;  -- an estimate of one of the two is not an estimate of both
    delete from public.bud_categories where id = p_from;
  elsif p_kind = 'bud_suppliers' then
    if not exists (select 1 from public.bud_suppliers where id = p_into) then raise exception 'bad target'; end if;
    update public.bud_lines set supplier_id = p_into where supplier_id = p_from;
    update public.bud_expenses set supplier_id = p_into where supplier_id = p_from;
    -- the one that stays keeps the link to the finance system and the details it was missing, so the next sync does not add the other again
    with gone as (delete from public.bud_suppliers where id = p_from returning *)
      update public.bud_suppliers s set fin_supplier_id = coalesce(s.fin_supplier_id, g.fin_supplier_id), vat_id = coalesce(nullif(s.vat_id, ''), g.vat_id), phone = coalesce(nullif(s.phone, ''), g.phone),
        email = coalesce(nullif(s.email, ''), g.email), trade = coalesce(nullif(s.trade, ''), g.trade) from gone g where s.id = p_into;
  else raise exception 'bad kind';
  end if;
end $$;

-- rows from an older backup or an older screen get the values of the columns they do not know
create or replace function public.bud_fill(p_table text, p_rows jsonb) returns jsonb
language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(case p_table
    when 'bud_projects' then '{"low_pct":5,"high_pct":10}'::jsonb
    when 'bud_lines' then '{"title":"","uom":""}'::jsonb
    when 'bud_suppliers' then '{"trade":""}'::jsonb
    when 'bud_expenses' then '{"approval":"approved","invoice_no":"","pay_method":""}'::jsonb
    else '{}'::jsonb end || r), '[]'::jsonb) from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) r
$$;

-- replace one expense by its parts (or the parts by one): money is never counted twice and never lost.
-- p_old is what the person saw; when someone changed or paid it meanwhile, nothing happens.
create or replace function public.bud_replace_expenses(p_old jsonb, p_add jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare total_before numeric; total_after numeric; n int; ids uuid[];
begin
  select array_agg((r ->> 'id')::uuid), coalesce(sum((r ->> 'gross')::numeric), 0) into ids, total_before from jsonb_array_elements(p_old) r;
  perform 1 from public.bud_expenses where id = any(ids) for update;
  select count(*) into n from public.bud_expenses e join jsonb_array_elements(p_old) r on (r ->> 'id')::uuid = e.id
    where e.status = r ->> 'status' and e.gross = (r ->> 'gross')::numeric and e.project_id = (r ->> 'project_id')::uuid;
  if n <> jsonb_array_length(p_old) then raise exception 'the expense was changed by someone else' using errcode = 'P0409'; end if;
  select coalesce(sum((r ->> 'gross')::numeric), 0) into total_after from jsonb_array_elements(p_add) r;
  if total_before <> total_after then raise exception 'the parts do not add up'; end if;
  delete from public.bud_expenses where id = any(ids);
  get diagnostics n = row_count;
  if n <> jsonb_array_length(p_old) then raise exception 'the expense was changed by someone else' using errcode = 'P0409'; end if;
  insert into public.bud_expenses select * from jsonb_populate_recordset(null::public.bud_expenses, public.bud_fill('bud_expenses', p_add));
end $$;

-- a backup comes back all at once or not at all. Every project in it returns to exactly what the backup holds; other projects stay.
create or replace function public.bud_restore(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare ids uuid[] := array(select (r ->> 'id')::uuid from jsonb_array_elements(p -> 'bud_projects') r);
begin
  perform set_config('bud.quiet', '1', true);  -- one line in the history, not one for every row
  delete from public.bud_controls where project_id = any(ids);
  delete from public.bud_stages where project_id = any(ids);
  delete from public.bud_expenses where project_id = any(ids) or id in (select (r ->> 'id')::uuid from jsonb_array_elements(p -> 'bud_expenses') r);
  delete from public.bud_lines where project_id = any(ids);
  delete from public.bud_units where project_id = any(ids);
  insert into public.bud_projects select * from jsonb_populate_recordset(null::public.bud_projects, public.bud_fill('bud_projects', p -> 'bud_projects'))
    on conflict (id) do update set name = excluded.name, address = excluded.address, budget = excluded.budget, budget_vat = excluded.budget_vat, contingency_pct = excluded.contingency_pct,
      status = excluded.status, start_date = excluded.start_date, end_date = excluded.end_date, notes = excluded.notes, legacy_id = excluded.legacy_id,
      final_cost = excluded.final_cost, near_pct = excluded.near_pct, low_pct = excluded.low_pct, high_pct = excluded.high_pct;
  insert into public.bud_categories select * from jsonb_populate_recordset(null::public.bud_categories, p -> 'bud_categories')
    on conflict (id) do update set name = excluded.name, group_name = excluded.group_name, sort = excluded.sort;
  insert into public.bud_suppliers select * from jsonb_populate_recordset(null::public.bud_suppliers, public.bud_fill('bud_suppliers', p -> 'bud_suppliers'))
    on conflict (id) do update set name = excluded.name, phone = excluded.phone, email = excluded.email, vat_id = excluded.vat_id, notes = excluded.notes, fin_supplier_id = excluded.fin_supplier_id, trade = excluded.trade;
  insert into public.bud_units select * from jsonb_populate_recordset(null::public.bud_units, p -> 'bud_units');
  insert into public.bud_lines select * from jsonb_populate_recordset(null::public.bud_lines, public.bud_fill('bud_lines', p -> 'bud_lines'));
  insert into public.bud_expenses select * from jsonb_populate_recordset(null::public.bud_expenses, public.bud_fill('bud_expenses', p -> 'bud_expenses'));
  insert into public.bud_reminders select * from jsonb_populate_recordset(null::public.bud_reminders, p -> 'bud_reminders')
    on conflict (id) do update set project_id = excluded.project_id, title = excluded.title, remind_on = excluded.remind_on, wa = excluded.wa, done = excluded.done;
  insert into public.bud_settings select * from jsonb_populate_recordset(null::public.bud_settings, p -> 'bud_settings')
    on conflict (id) do update set recipients = excluded.recipients, wa_enabled = excluded.wa_enabled, wa_overrun = excluded.wa_overrun, near_pct = excluded.near_pct, auto_mark_paid = excluded.auto_mark_paid;
  insert into public.bud_controls select * from jsonb_populate_recordset(null::public.bud_controls, coalesce(p -> 'bud_controls', '[]'));
  insert into public.bud_stages select * from jsonb_populate_recordset(null::public.bud_stages, coalesce(p -> 'bud_stages', '[]'));
  insert into public.bud_baselines select * from jsonb_populate_recordset(null::public.bud_baselines, coalesce(p -> 'bud_baselines', '[]')) on conflict do nothing;
  perform set_config('bud.quiet', '', true);
  perform public.bud_note_restore(ids);
end $$;
create or replace function public.bud_note_restore(p_ids uuid[]) returns void
language sql security definer set search_path = '' as $$
  insert into public.bud_log (actor, project_id, table_name, row_id, action) select auth.jwt() ->> 'email', i, 'bud_projects', i, 'restore' from unnest(p_ids) i where public.is_site_staff()
$$;
revoke all on function public.bud_merge(text, uuid, uuid), public.bud_replace_expenses(jsonb, jsonb), public.bud_restore(jsonb), public.bud_fill(text, jsonb), public.bud_note_restore(uuid[]) from public, anon;
grant execute on function public.bud_merge(text, uuid, uuid), public.bud_replace_expenses(jsonb, jsonb), public.bud_restore(jsonb), public.bud_fill(text, jsonb), public.bud_note_restore(uuid[]) to authenticated;

-- ---------- the categories ----------
insert into public.bud_categories (name, group_name, sort) values
  ('רכישת קרקע', 'קרקע, אגרות ומימון', 1),
  ('אגרות, היטלים והיתרים', 'קרקע, אגרות ומימון', 2),
  ('מימון וריביות', 'קרקע, אגרות ומימון', 3),
  ('שיווק ומכירות', 'קרקע, אגרות ומימון', 4),
  ('תכנון ואדריכלות', 'תכנון ויועצים', 646),
  ('יועצים', 'תכנון ויועצים', 648),
  ('פיקוח וניהול פרויקט', 'ניהול, לוגיסטיקה ושונות', 685),
  ('קבלני משנה', 'ניהול, לוגיסטיקה ושונות', 705),
  ('הוצאות כלליות', 'ניהול, לוגיסטיקה ושונות', 765),
  ('מודד', 'עבודות הכנה ושלד', 10),
  ('גידור אתר', 'עבודות הכנה ושלד', 20),
  ('עבודות טרקטור', 'עבודות הכנה ושלד', 30),
  ('מחפרון', 'עבודות הכנה ושלד', 40),
  ('חפירה', 'עבודות הכנה ושלד', 50),
  ('עבודות קידוח', 'עבודות הכנה ושלד', 60),
  ('כלונסאות', 'עבודות הכנה ושלד', 70),
  ('קבלן שלד', 'עבודות הכנה ושלד', 80),
  ('ברזל', 'עבודות הכנה ושלד', 90),
  ('בטון', 'עבודות הכנה ושלד', 100),
  ('משאבות בטון', 'עבודות הכנה ושלד', 110),
  ('חומרי בניין (כללי)', 'עבודות הכנה ושלד', 120),
  ('פיגומים', 'עבודות הכנה ושלד', 130),
  ('אינסטלטור', 'מערכות ותשתיות', 140),
  ('צינורות מי גשם', 'מערכות ותשתיות', 150),
  ('פתרונות מי גשם', 'מערכות ותשתיות', 160),
  ('חשמל', 'מערכות ותשתיות', 170),
  ('תקשורת', 'מערכות ותשתיות', 180),
  ('מיזוג אוויר', 'מערכות ותשתיות', 190),
  ('ספרינקלרים - גילוי עשן + גלגלון', 'מערכות ותשתיות', 200),
  ('גז', 'מערכות ותשתיות', 210),
  ('מתח נמוך / מצלמות ואביזרים', 'מערכות ותשתיות', 220),
  ('דוד שמש', 'מערכות ותשתיות', 230),
  ('מעלית', 'מערכות ותשתיות', 240),
  ('בורות חלחול', 'מערכות ותשתיות', 250),
  ('ממ"ד', 'מערכות ותשתיות', 260),
  ('סט ממ"דים', 'מערכות ותשתיות', 270),
  ('מסנני ממ"ד', 'מערכות ותשתיות', 280),
  ('איטום מרתף', 'איטום', 290),
  ('איטום גג עליון ומרפסות', 'איטום', 300),
  ('איטום בריכות', 'איטום', 310),
  ('איטום מקלחות', 'איטום', 320),
  ('איטום קופינג', 'איטום', 330),
  ('טיח - עבודה', 'עבודות טיח וגמר חוץ', 340),
  ('חומר לשליכט צבעוני', 'עבודות טיח וגמר חוץ', 350),
  ('חומרים לטיח', 'עבודות טיח וגמר חוץ', 360),
  ('מסתורי כביסה', 'עבודות טיח וגמר חוץ', 370),
  ('אלומיניום', 'עבודות טיח וגמר חוץ', 380),
  ('פרגולות אלומיניום', 'עבודות טיח וגמר חוץ', 390),
  ('עבודות ריצוף - חומר לבן', 'עבודות גמר פנים וריצוף', 400),
  ('עבודות ביצוע ריצוף', 'עבודות גמר פנים וריצוף', 410),
  ('ריצוף לובי ושטחים משותפים', 'עבודות גמר פנים וריצוף', 420),
  ('פרקט עץ תלת שכבתי (חומר)', 'עבודות גמר פנים וריצוף', 430),
  ('עבודה - פרקט תלת שכבתי', 'עבודות גמר פנים וריצוף', 440),
  ('מדרגות פנים', 'עבודות גמר פנים וריצוף', 450),
  ('אדני חלון', 'עבודות גמר פנים וריצוף', 460),
  ('גבס', 'עבודות גמר פנים וריצוף', 470),
  ('צבע פנים', 'עבודות גמר פנים וריצוף', 480),
  ('מטבח', 'נגרות, כלים ודלתות', 490),
  ('ארונות אמבטיה', 'נגרות, כלים ודלתות', 500),
  ('כלים סניטריים (לבן)', 'נגרות, כלים ודלתות', 510),
  ('דלתות פנים', 'נגרות, כלים ודלתות', 520),
  ('דלת כניסה', 'נגרות, כלים ודלתות', 530),
  ('דלתות אש', 'נגרות, כלים ודלתות', 540),
  ('מסגרות - מעקות פנים', 'מסגרות וזכוכית', 550),
  ('מעקה זכוכית', 'מסגרות וזכוכית', 560),
  ('פיתוח (כללי)', 'שטחים משותפים, פיתוח וגינון', 570),
  ('פיתוח לובי', 'שטחים משותפים, פיתוח וגינון', 580),
  ('מדרגות לובי', 'שטחים משותפים, פיתוח וגינון', 590),
  ('גינון - שטח ציבורי', 'שטחים משותפים, פיתוח וגינון', 600),
  ('בריכות', 'שטחים משותפים, פיתוח וגינון', 610),
  ('שילוט', 'שטחים משותפים, פיתוח וגינון', 620),
  ('תיבות דואר', 'שטחים משותפים, פיתוח וגינון', 630),
  ('ארונות פח', 'שטחים משותפים, פיתוח וגינון', 640),
  ('תכנון מהנדס', 'תכנון ויועצים', 650),
  ('תכנון מרתף', 'תכנון ויועצים', 660),
  ('תכנון בריכה', 'תכנון ויועצים', 670),
  ('הדפסות', 'תכנון ויועצים', 680),
  ('מנהל עבודה', 'ניהול, לוגיסטיקה ושונות', 690),
  ('עובד כללי', 'ניהול, לוגיסטיקה ושונות', 700),
  ('פועלים יומית', 'ניהול, לוגיסטיקה ושונות', 710),
  ('ביטוח אתר', 'ניהול, לוגיסטיקה ושונות', 720),
  ('מכולות (פינוי פסולת)', 'ניהול, לוגיסטיקה ושונות', 730),
  ('הובלה', 'ניהול, לוגיסטיקה ושונות', 740),
  ('ניקיון', 'ניהול, לוגיסטיקה ושונות', 750),
  ('בדיקות מעבדה', 'ניהול, לוגיסטיקה ושונות', 760),
  ('שונות', 'ניהול, לוגיסטיקה ושונות', 770)
on conflict (name) do nothing;
notify pgrst, 'reload schema';
