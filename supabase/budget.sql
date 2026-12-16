-- Project budgets (bud_*): projects, categories, suppliers, units, budget lines, expenses, reminders, share links.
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

-- ---------- access ----------
do $$
declare t text;
begin
  foreach t in array array['bud_projects','bud_categories','bud_suppliers','bud_units','bud_lines','bud_expenses','bud_reminders','bud_settings','bud_shares','bud_sent'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated, service_role', t);
    execute format('drop policy if exists "budget staff" on public.%I', t);
    if t = 'bud_sent' then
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
    delete from public.bud_categories where id = p_from;
  elsif p_kind = 'bud_suppliers' then
    if not exists (select 1 from public.bud_suppliers where id = p_into) then raise exception 'bad target'; end if;
    update public.bud_lines set supplier_id = p_into where supplier_id = p_from;
    update public.bud_expenses set supplier_id = p_into where supplier_id = p_from;
    delete from public.bud_suppliers where id = p_from;
  else raise exception 'bad kind';
  end if;
end $$;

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
  insert into public.bud_expenses select * from jsonb_populate_recordset(null::public.bud_expenses, p_add);
end $$;

-- a backup comes back all at once or not at all. Every project in it returns to exactly what the backup holds; other projects stay.
create or replace function public.bud_restore(p jsonb) returns void
language plpgsql security invoker set search_path = '' as $$
declare ids uuid[] := array(select (r ->> 'id')::uuid from jsonb_array_elements(p -> 'bud_projects') r);
begin
  delete from public.bud_expenses where project_id = any(ids) or id in (select (r ->> 'id')::uuid from jsonb_array_elements(p -> 'bud_expenses') r);
  delete from public.bud_lines where project_id = any(ids);
  delete from public.bud_units where project_id = any(ids);
  insert into public.bud_projects select * from jsonb_populate_recordset(null::public.bud_projects, p -> 'bud_projects')
    on conflict (id) do update set name = excluded.name, address = excluded.address, budget = excluded.budget, budget_vat = excluded.budget_vat, contingency_pct = excluded.contingency_pct,
      status = excluded.status, start_date = excluded.start_date, end_date = excluded.end_date, notes = excluded.notes, legacy_id = excluded.legacy_id;
  insert into public.bud_categories select * from jsonb_populate_recordset(null::public.bud_categories, p -> 'bud_categories')
    on conflict (id) do update set name = excluded.name, group_name = excluded.group_name, sort = excluded.sort;
  insert into public.bud_suppliers select * from jsonb_populate_recordset(null::public.bud_suppliers, p -> 'bud_suppliers')
    on conflict (id) do update set name = excluded.name, phone = excluded.phone, email = excluded.email, vat_id = excluded.vat_id, notes = excluded.notes, fin_supplier_id = excluded.fin_supplier_id;
  insert into public.bud_units select * from jsonb_populate_recordset(null::public.bud_units, p -> 'bud_units');
  insert into public.bud_lines select * from jsonb_populate_recordset(null::public.bud_lines, p -> 'bud_lines');
  insert into public.bud_expenses select * from jsonb_populate_recordset(null::public.bud_expenses, p -> 'bud_expenses');
  insert into public.bud_reminders select * from jsonb_populate_recordset(null::public.bud_reminders, p -> 'bud_reminders')
    on conflict (id) do update set project_id = excluded.project_id, title = excluded.title, remind_on = excluded.remind_on, wa = excluded.wa, done = excluded.done;
  insert into public.bud_settings select * from jsonb_populate_recordset(null::public.bud_settings, p -> 'bud_settings')
    on conflict (id) do update set recipients = excluded.recipients, wa_enabled = excluded.wa_enabled, wa_overrun = excluded.wa_overrun, near_pct = excluded.near_pct, auto_mark_paid = excluded.auto_mark_paid;
end $$;
revoke all on function public.bud_merge(text, uuid, uuid), public.bud_replace_expenses(jsonb, jsonb), public.bud_restore(jsonb) from public, anon;
grant execute on function public.bud_merge(text, uuid, uuid), public.bud_replace_expenses(jsonb, jsonb), public.bud_restore(jsonb) to authenticated;

-- ---------- the categories ----------
insert into public.bud_categories (name, group_name, sort) values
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
