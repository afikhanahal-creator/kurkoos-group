-- Kurkoos Academy: the students' portal (/academy). Safe to run again.
--
-- A student has NO Supabase account and never holds a database token: these tables are for the server only (service role, in
-- server/academy.js). Row level security is on with no policy, and the browser roles have no rights, so neither a visitor nor a signed-in
-- member of the office can read them from a browser. Passwords are scrypt hashes, sessions and set-password links are kept as hashes.
create table if not exists public.acad_students (
  id             uuid primary key default gen_random_uuid(),
  email          text not null unique check (email = lower(email)),
  name           text not null,
  phone          text not null default '',
  pass_hash      text,
  setup_hash     text,
  setup_until    timestamptz,
  status         text not null default 'invited' check (status in ('invited', 'active', 'frozen', 'blocked')),
  course_id      uuid,
  modules        int[] not null default '{}',          -- nothing is open until a manager opens it
  view_until     timestamptz,                          -- three separate clocks. null = no end
  tools_until    timestamptz,
  tools_on       boolean not null default true,
  access_granted_at        timestamptz,                -- the first time a course was given. Never moves
  download_access_start_at timestamptz,
  download_access_expires_at timestamptz,              -- 12 calendar months from the start; changed only by a manager, and logged
  progress       jsonb not null default '{}',
  last_login     timestamptz,
  created_at     timestamptz not null default now(),
  created_by     text not null default ''
);
create table if not exists public.acad_sessions (
  token_hash text primary key,
  student_id uuid not null references public.acad_students (id) on delete cascade,
  created_at timestamptz not null default now(),
  seen_at    timestamptz not null default now(),
  expires_at timestamptz not null,
  device     text not null default ''
);
create index if not exists acad_sessions_student on public.acad_sessions (student_id);
create table if not exists public.acad_events (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  student_id uuid,                                     -- no reference: the record stays when a student is deleted
  actor      text not null default 'student',
  type       text not null,
  course_id  uuid,
  module     int,
  resource   text not null default '',
  result     text not null default 'ok',
  meta       jsonb not null default '{}',
  net        text not null default ''                  -- keyed hash of the network address, never the address
);
create index if not exists acad_events_student on public.acad_events (student_id, at desc);
create index if not exists acad_events_type on public.acad_events (type, at desc);
create index if not exists acad_events_net on public.acad_events (net, type, at desc);
create table if not exists public.acad_messages (
  id         uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.acad_students (id) on delete cascade,
  kind       text not null check (kind in ('work', 'question', 'note', 'task')),   -- the student's work and questions; the mentor's notes and tasks
  module     int,
  body       text not null check (length(body) <= 8000),
  reply      text,
  reply_by   text,
  created_at timestamptz not null default now(),
  replied_at timestamptz
);
create index if not exists acad_messages_student on public.acad_messages (student_id, created_at desc);

alter table public.acad_students enable row level security;
alter table public.acad_sessions enable row level security;
alter table public.acad_events   enable row level security;
alter table public.acad_messages enable row level security;
revoke all on table public.acad_students, public.acad_sessions, public.acad_events, public.acad_messages from public, anon, authenticated;
grant all on table public.acad_students, public.acad_sessions, public.acad_events, public.acad_messages to service_role;

-- the record is written once: nobody edits it, not even the server
create or replace function public.acad_events_locked() returns trigger language plpgsql set search_path = public as $$
begin raise exception 'acad_events is append only'; end $$;
drop trigger if exists acad_events_locked on public.acad_events;
create trigger acad_events_locked before update on public.acad_events for each row execute function public.acad_events_locked();
revoke all on function public.acad_events_locked() from public, anon, authenticated;

-- two devices may save at the same moment: each change is merged into the saved progress under a lock, one part at a time
create or replace function public.acad_progress(p_student uuid, p_patch jsonb) returns jsonb
language plpgsql security invoker set search_path = public as $$
declare cur jsonb; k text; v jsonb;
begin
  select progress into cur from public.acad_students where id = p_student for update;
  if cur is null then return null; end if;
  for k, v in select * from jsonb_each(p_patch) loop
    if jsonb_typeof(v) = 'object' and k <> 'last' then
      declare i text; w jsonb; part jsonb := coalesce(cur -> k, '{}');
      begin
        for i, w in select * from jsonb_each(v) loop
          if jsonb_typeof(w) = 'object' then part := part || jsonb_build_object(i, coalesce(part -> i, '{}') || w); else part := part || jsonb_build_object(i, w); end if;
        end loop;
        cur := cur || jsonb_build_object(k, part);
      end;
    else cur := cur || jsonb_build_object(k, v); end if;
  end loop;
  if length(cur::text) > 400000 then raise exception 'progress too large'; end if;
  update public.acad_students set progress = cur where id = p_student;
  return cur;
end $$;
revoke all on function public.acad_progress(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.acad_progress(uuid, jsonb) to service_role;
