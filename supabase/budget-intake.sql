-- Taking in many invoices at once (/admin/budget/intake). Runs after supabase/budget.sql, and can be run again at any time.
-- It only adds: two tables and two functions. No table, row or policy that exists is changed.
--
-- Stage A: a scan is cut into documents, each one is stored and read. Nothing here is an expense yet.
-- Stage B: bud_intake_commit() turns the documents that a person approved into expenses of one project, all of them or none.

create table if not exists public.bud_intakes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  actor text default (auth.jwt() ->> 'email'),
  files jsonb not null default '[]',             -- [{ name, pages, hash }] as they were uploaded
  pages int not null default 0,                  -- pages that should be stored; fewer in bud_intake_docs = the upload was cut off
  status text not null default 'open' check (status in ('open', 'done')),
  project_id uuid references public.bud_projects (id) on delete set null,
  done_at timestamptz,
  done_by text
);
create index if not exists bud_intakes_recent on public.bud_intakes (created_at desc);

create table if not exists public.bud_intake_docs (
  id uuid primary key default gen_random_uuid(), -- becomes the id of the expense, so the same document can never be two
  intake_id uuid not null references public.bud_intakes (id) on delete cascade,
  sort double precision not null default 0,
  file_name text not null default '',
  pages int[] not null default '{}',             -- the pages of that file
  hash text not null default '',                 -- the file's fingerprint and the pages
  doc_path text not null,                        -- this document alone, in the bucket budget-docs
  state text not null default 'waiting' check (state in ('waiting', 'read', 'failed', 'done', 'joined')),
  error text not null default '',
  reading jsonb,                                 -- what was read; never changed by a person
  edits jsonb not null default '{}',             -- what a person corrected or decided
  created_at timestamptz not null default now()
);
create index if not exists bud_intake_docs_intake on public.bud_intake_docs (intake_id, sort);
create index if not exists bud_intake_docs_hash on public.bud_intake_docs (hash);

do $$
declare t text;
begin
  foreach t in array array['bud_intakes', 'bud_intake_docs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon', t);
    execute format('grant select, insert, update, delete on table public.%I to authenticated, service_role', t);
    execute format('drop policy if exists "budget staff" on public.%I', t);
    execute format('create policy "budget staff" on public.%I for all to authenticated using (public.is_site_staff()) with check (public.is_site_staff())', t);
  end loop;
end $$;

-- every approved document becomes an expense of the project, with its new suppliers, in one step.
-- Returns how many were added: 0 = they were already taken in (the button was pressed twice, or the answer got lost on the way).
create or replace function public.bud_intake_commit(p_intake uuid, p_project uuid, p_suppliers jsonb, p_expenses jsonb) returns int
language plpgsql security invoker set search_path = '' as $$
declare ids uuid[]; ready int; done int;
begin
  perform 1 from public.bud_intakes where id = p_intake for update;
  if not found then raise exception 'the intake is gone' using errcode = 'P0409'; end if;
  select array_agg(distinct (r ->> 'id')::uuid) into ids from jsonb_array_elements(p_expenses) r;
  if ids is null then return 0; end if;
  if exists (select 1 from jsonb_array_elements(p_expenses) r where (r ->> 'project_id')::uuid is distinct from p_project) then
    raise exception 'an expense of another project' using errcode = '23514';
  end if;
  select count(*) filter (where d.state = 'read'), count(*) filter (where d.state = 'done') into ready, done
    from public.bud_intake_docs d where d.intake_id = p_intake and d.id = any(ids);
  if done = cardinality(ids) then return 0; end if;
  if ready <> cardinality(ids) then raise exception 'a document was changed meanwhile' using errcode = 'P0409'; end if;
  insert into public.bud_suppliers select * from jsonb_populate_recordset(null::public.bud_suppliers, public.bud_fill('bud_suppliers', p_suppliers));
  insert into public.bud_expenses select * from jsonb_populate_recordset(null::public.bud_expenses, public.bud_fill('bud_expenses', p_expenses));
  update public.bud_intake_docs set state = 'done' where id = any(ids);
  update public.bud_intakes i set project_id = p_project, done_at = now(), done_by = auth.jwt() ->> 'email',
    status = case when exists (select 1 from public.bud_intake_docs d where d.intake_id = i.id and d.state not in ('done', 'joined') and d.edits ->> 'skip' is distinct from 'true') then 'open' else 'done' end
    where i.id = p_intake;
  return ready;
end $$;

-- the wrong project was chosen: the expenses go, the documents and what was corrected in them stay
create or replace function public.bud_intake_undo(p_intake uuid) returns int
language plpgsql security invoker set search_path = '' as $$
declare n int;
begin
  perform 1 from public.bud_intakes where id = p_intake for update;
  delete from public.bud_expenses e using public.bud_intake_docs d where d.intake_id = p_intake and d.state = 'done' and e.id = d.id;
  get diagnostics n = row_count;
  update public.bud_intake_docs set state = 'read' where intake_id = p_intake and state = 'done';
  update public.bud_intakes set status = 'open', project_id = null, done_at = null, done_by = null where id = p_intake;
  return n;
end $$;
revoke all on function public.bud_intake_commit(uuid, uuid, jsonb, jsonb), public.bud_intake_undo(uuid) from public, anon;
grant execute on function public.bud_intake_commit(uuid, uuid, jsonb, jsonb), public.bud_intake_undo(uuid) to authenticated;
notify pgrst, 'reload schema';
