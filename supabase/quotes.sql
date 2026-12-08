-- Price quotes (/admin/quotes): documents, versions, customer links, handwriting scans.
--
-- Only the server (server/quotes.js, service role) reads and writes these tables: row level security is on and there are
-- no permissive policies, so a signed-in browser and an anonymous visitor both see nothing. The server checks that the
-- caller is site staff (is_site_staff), and a customer link is checked by its own token.
-- Pictures (logo, signature, page photos) are in the private bucket `quote-files`, which site staff upload to directly.
--
-- Needs site_staff.sql (public.is_site_staff). Safe to re-run.

create table if not exists public.quote_settings (
  id         int primary key default 1 check (id = 1),
  settings   jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.quote_counters (
  doc_type    text primary key,
  next_number int not null
);

create table if not exists public.quote_scans (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid,
  created_at  timestamptz not null default now()
);

create table if not exists public.quote_scan_pages (
  scan_id     uuid not null references public.quote_scans (id) on delete cascade,
  page_no     int not null,
  original_id uuid not null,
  enhanced_id uuid not null,
  reading_a   jsonb,
  reading_b   jsonb,
  review      jsonb,
  primary key (scan_id, page_no)
);

create table if not exists public.quote_documents (
  id          uuid primary key default gen_random_uuid(),
  type        text not null,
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
  archived_at timestamptz,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (type, number)
);
create index if not exists quote_documents_list on public.quote_documents (updated_at desc);

create table if not exists public.quote_versions (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.quote_documents (id) on delete cascade,
  data        jsonb not null,
  branding    jsonb not null,
  total       double precision not null,
  created_at  timestamptz not null default clock_timestamp()
);
create index if not exists quote_versions_doc on public.quote_versions (document_id, created_at desc);

-- A view link works for anyone who has it. An edit link also needs a six-digit code (kept only as a hash).
create table if not exists public.quote_links (
  id          uuid primary key default gen_random_uuid(),
  document_id uuid not null references public.quote_documents (id) on delete cascade,
  token       text not null unique,
  permission  text not null check (permission in ('view', 'edit')),
  code_hash   text,
  revoked_at  timestamptz,
  created_at  timestamptz not null default now()
);
create index if not exists quote_links_doc on public.quote_links (document_id);

create table if not exists public.quote_link_sessions (
  token_hash text primary key,
  link_id    uuid not null references public.quote_links (id) on delete cascade,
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
  foreach t in array array['quote_settings', 'quote_counters', 'quote_scans', 'quote_scan_pages', 'quote_documents', 'quote_versions', 'quote_links', 'quote_link_sessions', 'quote_attempts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
    execute format('grant all on table public.%I to service_role', t);
  end loop;
end $$;

-- ---------- functions (one transaction each) ----------

create or replace function public.quote_snapshot(d public.quote_documents) returns void
language plpgsql set search_path = public as $$
begin
  insert into quote_versions (document_id, data, branding, total) values (d.id, d.data, d.branding, d.total);
  delete from quote_versions where document_id = d.id and id not in
    (select id from quote_versions where document_id = d.id order by created_at desc limit 100);
end $$;

-- Numbers come from one counter row inside the same transaction, so two devices never get the same one.
-- A scan produces one document, even if the button is pressed twice.
create or replace function public.quote_create(p_type text, p_first int, p_data jsonb, p_branding jsonb, p_total double precision, p_scan uuid default null)
returns jsonb language plpgsql set search_path = public as $$
declare n int; d quote_documents; s quote_scans;
begin
  if p_scan is not null then
    select * into s from quote_scans where id = p_scan for update;
    if not found then return jsonb_build_object('error', 'missing'); end if;
    if s.document_id is not null then return jsonb_build_object('error', 'exists', 'id', s.document_id); end if;
  end if;
  insert into quote_counters as c (doc_type, next_number) values (p_type, p_first + 1)
    on conflict (doc_type) do update set next_number = c.next_number + 1
    returning c.next_number - 1 into n;
  insert into quote_documents (type, number, client_name, subject, doc_date, total, data, branding, scan_id)
    values (p_type, n, p_data ->> 'clientName', p_data ->> 'subject', (p_data ->> 'date')::date, p_total, p_data, p_branding, p_scan)
    returning * into d;
  if p_scan is not null then update quote_scans set document_id = d.id where id = p_scan; end if;
  return jsonb_build_object('doc', to_jsonb(d));
end $$;

-- Saves an edit. p_rev is the revision the editor started from: if another device saved in between, the save is refused.
-- The state before each stretch of editing (and before every design change) is kept as a version.
create or replace function public.quote_save(p_id uuid, p_rev int, p_data jsonb, p_branding jsonb, p_total double precision)
returns jsonb language plpgsql set search_path = public as $$
declare d quote_documents;
begin
  select * into d from quote_documents where id = p_id and deleted_at is null for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  if p_rev is not null and d.rev <> p_rev then return jsonb_build_object('error', 'conflict'); end if;
  if p_branding is not null or not exists (select 1 from quote_versions where document_id = p_id and created_at > now() - interval '5 minutes') then
    perform quote_snapshot(d);
  end if;
  update quote_documents set
    data = coalesce(p_data, data), branding = coalesce(p_branding, branding), total = coalesce(p_total, total),
    client_name = coalesce(p_data ->> 'clientName', client_name), subject = coalesce(p_data ->> 'subject', subject),
    doc_date = coalesce((p_data ->> 'date')::date, doc_date), rev = rev + 1, updated_at = now()
    where id = p_id returning * into d;
  return jsonb_build_object('doc', to_jsonb(d));
end $$;

create or replace function public.quote_restore(p_id uuid, p_version uuid)
returns jsonb language plpgsql set search_path = public as $$
declare d quote_documents; v quote_versions;
begin
  select * into d from quote_documents where id = p_id and deleted_at is null for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  select * into v from quote_versions where id = p_version and document_id = p_id;
  if not found then return jsonb_build_object('error', 'version'); end if;
  perform quote_snapshot(d);
  update quote_documents set data = v.data, branding = v.branding, total = v.total, client_name = v.data ->> 'clientName',
    subject = v.data ->> 'subject', doc_date = (v.data ->> 'date')::date, rev = rev + 1, updated_at = now()
    where id = p_id returning * into d;
  return jsonb_build_object('doc', to_jsonb(d));
end $$;

create or replace function public.quote_list(p_q text, p_type text, p_from date, p_to date, p_archived boolean, p_limit int)
returns table (id uuid, type text, number int, status text, archived boolean, client_name text, subject text, doc_date date, total double precision, updated_at timestamptz)
language sql stable set search_path = public as $$
  select d.id, d.type, d.number, d.status, d.archived_at is not null, d.client_name, d.subject, d.doc_date, d.total, d.updated_at
  from quote_documents d
  where d.deleted_at is null and (d.archived_at is not null) = coalesce(p_archived, false)
    and (p_type is null or d.type = p_type) and (p_from is null or d.doc_date >= p_from) and (p_to is null or d.doc_date <= p_to)
    and (coalesce(p_q, '') = '' or strpos(lower(d.client_name), lower(p_q)) > 0 or strpos(lower(d.subject), lower(p_q)) > 0 or strpos(d.number::text, p_q) > 0)
  order by d.updated_at desc limit p_limit
$$;

create or replace function public.quote_add_page(p_scan uuid, p_original uuid, p_enhanced uuid, p_max int)
returns jsonb language plpgsql set search_path = public as $$
declare s quote_scans; n int;
begin
  select * into s from quote_scans where id = p_scan for update;
  if not found then return jsonb_build_object('error', 'missing'); end if;
  if s.document_id is not null then return jsonb_build_object('error', 'exists', 'id', s.document_id); end if;
  select coalesce(max(page_no), 0) + 1 into n from quote_scan_pages where scan_id = p_scan;
  if n > p_max then return jsonb_build_object('error', 'full'); end if;
  insert into quote_scan_pages (scan_id, page_no, original_id, enhanced_id) values (p_scan, n, p_original, p_enhanced);
  return jsonb_build_object('page_no', n);
end $$;

-- Counts a try at the access code BEFORE the code is checked, so parallel guesses cannot slip through. False = blocked.
create or replace function public.quote_attempt(p_key text, p_max int, p_minutes int)
returns boolean language plpgsql set search_path = public as $$
declare n int;
begin
  insert into quote_attempts as a (key, failures, window_ends) values (p_key, 1, now() + make_interval(mins => p_minutes))
    on conflict (key) do update set
      failures = case when a.window_ends < now() then 1 else a.failures + 1 end,
      window_ends = case when a.window_ends < now() then now() + make_interval(mins => p_minutes) else a.window_ends end
    returning a.failures into n;
  return n <= p_max;
end $$;

-- How many of these pictures are really in the bucket (a document never points at a file that is not there).
create or replace function public.quote_files_found(p_ids text[])
returns int language sql stable security definer set search_path = '' as $$
  select count(distinct o.name)::int from storage.objects o where o.bucket_id = 'quote-files' and o.name = any (p_ids)
$$;

do $$
declare f text;
begin
  foreach f in array array[
    'quote_snapshot(public.quote_documents)', 'quote_create(text, int, jsonb, jsonb, double precision, uuid)',
    'quote_save(uuid, int, jsonb, jsonb, double precision)', 'quote_restore(uuid, uuid)',
    'quote_list(text, text, date, date, boolean, int)', 'quote_add_page(uuid, uuid, uuid, int)',
    'quote_attempt(text, int, int)', 'quote_files_found(text[])'] loop
    execute 'revoke all on function public.' || f || ' from public, anon, authenticated';
    execute 'grant execute on function public.' || f || ' to service_role';
  end loop;
end $$;

-- ---------- pictures ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('quote-files', 'quote-files', false, 6291456, array['image/png', 'image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "quote files staff read" on storage.objects;
drop policy if exists "quote files staff insert" on storage.objects;
create policy "quote files staff read" on storage.objects for select to authenticated
  using (bucket_id = 'quote-files' and public.is_site_staff());
create policy "quote files staff insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'quote-files' and public.is_site_staff());
