-- Quotes and work accounts (הצעות מחיר וחשבונות עבודה), /admin/quotes.
--
-- Merged from the HYW Smart Quote app (2026-12-08). The browser never reads these tables: row level security is on and
-- there are no policies, and anon / authenticated have no grants. Only the server (api/[fn].js → server/quotes.js) reaches
-- them, with the service role, after it has checked that the caller is site staff (server/_auth.js). A customer opens a
-- document through a share link, which the server checks the same way.
--
-- Everything that must happen together (a number and its document, a save and its version, a scan and the document made
-- from it) happens inside one of the functions below, in one transaction.
--
-- Pictures (logo, signature, stamp, photographed pages) are kept in quote_files, in the database and not in Storage:
-- Storage is close to its free quota (CLAUDE.md), the database is not. The browser shrinks every photo before upload.
--
-- Safe to re-run. After the first run, run supabase/site_staff.sql again (the rule for every new public table).

create table if not exists public.quote_settings (
  id         int primary key default 1 check (id = 1),
  settings   jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.quote_counters (
  doc_type    text primary key,
  next_number int not null
);

create table if not exists public.quote_files (
  id         uuid primary key default gen_random_uuid(),
  mime       text not null check (mime in ('image/png', 'image/jpeg')),
  bytes      bytea not null,
  created_at timestamptz not null default now()
);

create table if not exists public.quote_scans (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid,
  created_at  timestamptz not null default now()
);

create table if not exists public.quote_scan_pages (
  scan_id     uuid not null references public.quote_scans (id) on delete cascade,
  page_no     int not null,
  original_id uuid not null references public.quote_files (id),
  enhanced_id uuid not null references public.quote_files (id),
  -- one slot per independent reading of the page; null until that reading arrived
  readings    jsonb not null default '[null, null]'::jsonb,
  review      jsonb,
  primary key (scan_id, page_no)
);

create table if not exists public.quote_documents (
  id          uuid primary key default gen_random_uuid(),
  type        text not null check (type in ('quote', 'work_account')),
  number      int not null,
  status      text not null default 'draft' check (status in ('draft', 'sent')),
  client_name text not null,
  subject     text not null,
  doc_date    date not null,
  total       double precision not null,
  data        jsonb not null,
  branding    jsonb not null,
  rev         int not null default 1,
  scan_id     uuid references public.quote_scans (id) on delete set null,
  created_by  uuid,
  archived_at timestamptz,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (type, number)
);
create index if not exists quote_documents_list on public.quote_documents (updated_at desc);

create table if not exists public.quote_document_versions (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.quote_documents (id) on delete cascade,
  data        jsonb not null,
  branding    jsonb not null,
  total       double precision not null,
  created_at  timestamptz not null default now()
);
create index if not exists quote_versions_by_document on public.quote_document_versions (document_id, created_at desc);

create table if not exists public.quote_share_links (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.quote_documents (id) on delete cascade,
  token       text not null unique,
  permission  text not null check (permission in ('view', 'edit')),
  code_hash   text,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists quote_links_by_document on public.quote_share_links (document_id);

create table if not exists public.quote_share_sessions (
  token_hash text primary key,
  link_id    uuid not null references public.quote_share_links (id) on delete cascade,
  expires_at timestamptz not null
);

create table if not exists public.quote_attempts (
  key         text primary key,
  failures    int not null,
  window_ends timestamptz not null
);

do $$
declare t text;
begin
  foreach t in array array['quote_settings', 'quote_counters', 'quote_files', 'quote_scans', 'quote_scan_pages', 'quote_documents',
    'quote_document_versions', 'quote_share_links', 'quote_share_sessions', 'quote_attempts']
  loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

-- ---- Documents -----------------------------------------------------------------------------------------------------

-- The columns a screen gets for one document (the same shape everywhere).
create or replace function public.quote_doc_json(d public.quote_documents)
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'id', d.id, 'type', d.type, 'number', d.number, 'status', d.status, 'archived', d.archived_at is not null,
    'rev', d.rev, 'scanId', d.scan_id, 'data', d.data, 'branding', d.branding, 'updatedAt', d.updated_at)
$$;

-- Numbers come from one counter row inside the same transaction, so two devices never get the same one.
create or replace function public.quote_create_document(p_type text, p_first int, p_data jsonb, p_branding jsonb, p_total double precision,
  p_scan uuid default null, p_by uuid default null)
returns jsonb language plpgsql as $$
declare
  n int;
  d public.quote_documents;
begin
  insert into public.quote_counters (doc_type, next_number) values (p_type, p_first + 1)
  on conflict (doc_type) do update set next_number = public.quote_counters.next_number + 1
  returning next_number - 1 into n;
  insert into public.quote_documents (type, number, client_name, subject, doc_date, total, data, branding, scan_id, created_by)
  values (p_type, n, p_data->>'clientName', p_data->>'subject', (p_data->>'date')::date, p_total, p_data, p_branding, p_scan, p_by)
  returning * into d;
  return public.quote_doc_json(d);
end $$;

create or replace function public.quote__lock(p_id uuid)
returns public.quote_documents language plpgsql as $$
declare d public.quote_documents;
begin
  select * into d from public.quote_documents where id = p_id and deleted_at is null for update;
  if not found then raise exception 'המסמך לא נמצא.' using errcode = 'QT404'; end if;
  return d;
end $$;

create or replace function public.quote__snapshot(d public.quote_documents)
returns void language plpgsql as $$
begin
  insert into public.quote_document_versions (document_id, data, branding, total) values (d.id, d.data, d.branding, d.total);
  delete from public.quote_document_versions where document_id = d.id and id not in
    (select id from public.quote_document_versions where document_id = d.id order by created_at desc limit 100);
end $$;

create or replace function public.quote__write(p_id uuid, p_data jsonb, p_branding jsonb, p_total double precision)
returns jsonb language plpgsql as $$
declare d public.quote_documents;
begin
  update public.quote_documents set client_name = p_data->>'clientName', subject = p_data->>'subject', doc_date = (p_data->>'date')::date,
    total = p_total, data = p_data, branding = p_branding, rev = rev + 1, updated_at = now()
  where id = p_id returning * into d;
  return public.quote_doc_json(d);
end $$;

-- Saves an edit. p_rev is the revision the editor started from: if another device saved in between, the save is refused
-- instead of silently overwriting that work. The state before each stretch of editing is kept as a version.
create or replace function public.quote_save_document(p_id uuid, p_rev int, p_data jsonb, p_total double precision)
returns jsonb language plpgsql as $$
declare d public.quote_documents;
begin
  d := public.quote__lock(p_id);
  if d.rev <> p_rev then raise exception 'המסמך עודכן ממכשיר אחר.' using errcode = 'QT409'; end if;
  if not exists (select 1 from public.quote_document_versions where document_id = p_id and created_at > now() - interval '5 minutes') then
    perform public.quote__snapshot(d);
  end if;
  return public.quote__write(p_id, p_data, d.branding, p_total);
end $$;

create or replace function public.quote_apply_branding(p_id uuid, p_branding jsonb)
returns jsonb language plpgsql as $$
declare d public.quote_documents;
begin
  d := public.quote__lock(p_id);
  perform public.quote__snapshot(d);
  return public.quote__write(p_id, d.data, p_branding, d.total);
end $$;

create or replace function public.quote_restore_version(p_id uuid, p_version uuid)
returns jsonb language plpgsql as $$
declare
  d public.quote_documents;
  v public.quote_document_versions;
begin
  d := public.quote__lock(p_id);
  select * into v from public.quote_document_versions where id = p_version and document_id = p_id;
  if not found then raise exception 'הגרסה לא נמצאה.' using errcode = 'QT404'; end if;
  perform public.quote__snapshot(d);
  return public.quote__write(p_id, v.data, v.branding, v.total);
end $$;

create or replace function public.quote_list_documents(p_q text default null, p_type text default null, p_from date default null,
  p_to date default null, p_archived boolean default false, p_limit int default 300)
returns jsonb language sql stable as $$
  with q as (select '%' || replace(replace(replace(coalesce(p_q, ''), '\', '\\'), '%', '\%'), '_', '\_') || '%' as pat)
  select coalesce(jsonb_agg(s.j order by s.u desc), '[]'::jsonb) from (
    select d.updated_at as u, jsonb_build_object('id', d.id, 'type', d.type, 'number', d.number, 'status', d.status,
      'archived', d.archived_at is not null, 'clientName', d.client_name, 'subject', d.subject, 'date', d.doc_date::text,
      'total', d.total, 'updatedAt', d.updated_at) as j
    from public.quote_documents d, q
    where d.deleted_at is null
      and (case when p_archived then d.archived_at is not null else d.archived_at is null end)
      and (coalesce(p_q, '') = '' or d.client_name ilike q.pat or d.subject ilike q.pat or d.number::text like q.pat)
      and (p_type is null or d.type = p_type)
      and (p_from is null or d.doc_date >= p_from)
      and (p_to is null or d.doc_date <= p_to)
    order by d.updated_at desc
    limit least(greatest(coalesce(p_limit, 300), 1), 500)
  ) s
$$;

-- ---- Scans ---------------------------------------------------------------------------------------------------------

create or replace function public.quote_add_scan_page(p_scan uuid, p_original text, p_enhanced text, p_max int default 20)
returns jsonb language plpgsql as $$
declare
  s public.quote_scans;
  nxt int;
  o uuid;
  e uuid;
begin
  select * into s from public.quote_scans where id = p_scan for update;
  if not found then raise exception 'הסריקה לא נמצאה.' using errcode = 'QT404'; end if;
  if s.document_id is not null then raise exception 'מהסריקה הזו כבר נוצר מסמך.' using errcode = 'QT409'; end if;
  select coalesce(max(page_no), 0) + 1 into nxt from public.quote_scan_pages where scan_id = p_scan;
  if nxt > p_max then raise exception 'אפשר לסרוק עד % עמודים במסמך אחד.', p_max using errcode = 'QT400'; end if;
  insert into public.quote_files (mime, bytes) values ('image/jpeg', decode(p_original, 'base64')) returning id into o;
  insert into public.quote_files (mime, bytes) values ('image/jpeg', decode(p_enhanced, 'base64')) returning id into e;
  insert into public.quote_scan_pages (scan_id, page_no, original_id, enhanced_id) values (p_scan, nxt, o, e);
  return jsonb_build_object('pageNo', nxt, 'originalId', o, 'enhancedId', e, 'review', null);
end $$;

-- Stores one reading in its slot. Two readings of the same page arrive from two requests at the same time: each writes
-- only its own slot, so neither overwrites the other.
create or replace function public.quote_store_reading(p_scan uuid, p_page int, p_slot int, p_reading jsonb)
returns jsonb language sql as $$
  update public.quote_scan_pages set readings = jsonb_set(readings, array[p_slot::text], p_reading)
  where scan_id = p_scan and page_no = p_page
  returning readings
$$;

-- Creates the document from what the person approved. A scan produces one document, even if the button is pressed twice.
create or replace function public.quote_approve_scan(p_scan uuid, p_type text, p_first int, p_data jsonb, p_branding jsonb,
  p_total double precision, p_by uuid default null)
returns jsonb language plpgsql as $$
declare
  s public.quote_scans;
  doc jsonb;
begin
  select * into s from public.quote_scans where id = p_scan for update;
  if not found then raise exception 'הסריקה לא נמצאה.' using errcode = 'QT404'; end if;
  if s.document_id is not null then
    raise exception 'מהסריקה הזו כבר נוצר מסמך.' using errcode = 'QT409', detail = s.document_id::text;
  end if;
  doc := public.quote_create_document(p_type, p_first, p_data, p_branding, p_total, p_scan, p_by);
  update public.quote_scans set document_id = (doc->>'id')::uuid where id = p_scan;
  return doc;
end $$;

create or replace function public.quote_delete_scan(p_scan uuid)
returns void language plpgsql as $$
declare
  s public.quote_scans;
  ids uuid[];
begin
  select * into s from public.quote_scans where id = p_scan for update;
  if not found then raise exception 'הסריקה לא נמצאה.' using errcode = 'QT404'; end if;
  if s.document_id is not null then raise exception 'הצילום שייך למסמך קיים ולכן לא נמחק.' using errcode = 'QT409'; end if;
  select array_agg(x) into ids from public.quote_scan_pages p, unnest(array[p.original_id, p.enhanced_id]) x where p.scan_id = p_scan;
  delete from public.quote_scans where id = p_scan;
  delete from public.quote_files where id = any(coalesce(ids, '{}'));
end $$;

-- ---- Files ---------------------------------------------------------------------------------------------------------

create or replace function public.quote_file_put(p_mime text, p_b64 text)
returns uuid language sql as $$
  insert into public.quote_files (mime, bytes) values (p_mime, decode(p_b64, 'base64')) returning id
$$;

create or replace function public.quote_file_get(p_id uuid)
returns jsonb language sql stable as $$
  select jsonb_build_object('mime', mime, 'b64', encode(bytes, 'base64')) from public.quote_files where id = p_id
$$;

-- ---- Share links ---------------------------------------------------------------------------------------------------

-- Counts an attempt before the code is checked, so parallel guesses cannot slip through together.
create or replace function public.quote_count_attempt(p_key text, p_minutes int)
returns int language sql as $$
  insert into public.quote_attempts (key, failures, window_ends) values (p_key, 1, now() + make_interval(mins => p_minutes))
  on conflict (key) do update set
    failures = case when public.quote_attempts.window_ends < now() then 1 else public.quote_attempts.failures + 1 end,
    window_ends = case when public.quote_attempts.window_ends < now() then excluded.window_ends else public.quote_attempts.window_ends end
  returning failures
$$;

-- ---- Backup --------------------------------------------------------------------------------------------------------

-- Everything, pictures included, in one JSON file (the "full backup" button in the settings).
create or replace function public.quote_backup()
returns jsonb language sql stable as $$
  select jsonb_build_object(
    'format', 'kurkoos-quotes-backup', 'version', 1, 'createdAt', now(),
    'settings', (select settings from public.quote_settings where id = 1),
    'tables', jsonb_build_object(
      'files', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'mime', mime, 'bytes', encode(bytes, 'base64'), 'created_at', created_at)), '[]') from public.quote_files),
      'scans', (select coalesce(jsonb_agg(to_jsonb(s)), '[]') from public.quote_scans s),
      'scan_pages', (select coalesce(jsonb_agg(to_jsonb(p)), '[]') from public.quote_scan_pages p),
      'documents', (select coalesce(jsonb_agg(to_jsonb(d)), '[]') from public.quote_documents d),
      'document_versions', (select coalesce(jsonb_agg(to_jsonb(v)), '[]') from public.quote_document_versions v),
      'share_links', (select coalesce(jsonb_agg(to_jsonb(l) - 'code_hash'), '[]') from public.quote_share_links l),
      'counters', (select coalesce(jsonb_agg(to_jsonb(c)), '[]') from public.quote_counters c)))
$$;

do $$
declare f text;
begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname like 'quote\_%'
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
