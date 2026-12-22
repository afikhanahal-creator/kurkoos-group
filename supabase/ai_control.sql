-- ============================================================
-- AI Usage & Cost Control Center (/admin?tab=ai) — docs/ai-control/README.md
--
-- What it holds:
--   ai_jobs      every operation that can cost money (an agent, a cron, a workflow, a webhook, a local task), with a stable id
--                (KG-FIN-SCANTICK, AF-WA-LEAD, PC-CC-MARKETPLACE …), its real trigger, the frequency the owner chose, quotas
--                and a budget. The server's gate (server/_ai-usage.js) reads it before an automatic run.
--   ai_usage     one row per AI / API call (or per aggregated batch from a collector): tokens, cost, status. cost_usd null = the
--                price is unknown (shown as "missing", never as 0).
--   ai_runs      every automatic run the gate allowed or skipped, and why (the "ran without effect" detection reads it).
--   ai_job_log   every change made from the control center (who, when, before, after).
--   ai_settings  global budget, alert thresholds and the over-budget policy.
--
-- Service role only: the screen reads and writes through /api/ai-control, which checks site staff first.
-- Safe to run again. Needs: site_staff.sql (is_site_staff), finance.sql (fin_agent_runs, for the history import).
-- ============================================================

create table if not exists public.ai_jobs (
  id text primary key check (id ~ '^[A-Z0-9][A-Z0-9_-]{2,63}$'),
  system text not null default 'לא משויך',
  project text not null default 'לא משויך',
  name text not null,
  description text,
  kind text not null default 'on_demand' check (kind in ('agent','cron','workflow','webhook','on_demand','local','system')),
  provider text,
  model text,
  trigger text not null default 'on_demand' check (trigger in ('vercel_cron','pg_cron','github_actions','claude_scheduled','windows_task','webhook','on_demand','unknown')),
  trigger_schedule text,          -- the cron of the real trigger: the highest frequency the job can run at
  trigger_ref text,               -- pg_cron job name, workflow file, scheduled task id, windows task name
  cadence jsonb not null default '{"mode":"trigger"}'::jsonb,
  status text not null default 'active' check (status in ('active','paused','stopped','unassigned','system')),
  critical boolean not null default false,
  monitored text not null default 'yes' check (monitored in ('yes','partial','no')),
  run_condition text,
  quota_calls_day int check (quota_calls_day is null or quota_calls_day >= 0),
  quota_tokens_day bigint check (quota_tokens_day is null or quota_tokens_day >= 0),
  budget_usd_month numeric(10,2) check (budget_usd_month is null or budget_usd_month >= 0),
  alert_factor numeric(6,2) not null default 2,
  approved_until timestamptz,     -- the policy "approval needed": extra runs over budget allowed until this moment
  last_run_at timestamptz,
  last_skip_at timestamptz,
  last_skip_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  updated_by text
);

create table if not exists public.ai_usage (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  job_id text,                    -- null: nobody claimed the call ("unassigned"). Not a foreign key: an unknown id is kept and registered.
  provider text not null,
  model text,
  feature text,
  calls int default 1,            -- null: the number of calls is not known (imported history)
  in_tokens bigint,
  out_tokens bigint,
  cache_read bigint,
  cache_write bigint,
  units numeric,                  -- images / seconds / characters, for the providers that do not bill tokens
  unit text,
  cost_usd numeric(14,6),         -- null: no price for this model
  cost_basis text,                -- list_price | estimate | reported | subscription
  duration_ms int,
  status text not null default 'ok' check (status in ('ok','error','skipped')),
  error text,
  run_id text,
  reason text,
  source text not null default 'server',   -- server | github | afik | collector | backfill
  prompt_hash text,
  meta jsonb
);
create index if not exists ai_usage_at on public.ai_usage (at desc);
create index if not exists ai_usage_job_at on public.ai_usage (job_id, at desc);
create unique index if not exists ai_usage_dedupe on public.ai_usage ((meta->>'dedupe')) where meta ? 'dedupe';

create table if not exists public.ai_runs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  job_id text not null,
  outcome text not null check (outcome in ('ran','skipped','failed')),
  why text,
  run_id text,
  duration_ms int,
  effect int                      -- what the run produced (documents read, articles written …), null when unknown
);
create index if not exists ai_runs_job_at on public.ai_runs (job_id, at desc);
create index if not exists ai_runs_run_id on public.ai_runs (run_id) where run_id is not null;

create table if not exists public.ai_job_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  job_id text,
  by_email text,
  action text not null,
  before jsonb,
  after jsonb,
  note text
);
create index if not exists ai_job_log_at on public.ai_job_log (at desc);

create table if not exists public.ai_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);
insert into public.ai_settings (key, value) values
  ('budget', '{"day_usd": 5, "week_usd": 25, "month_usd": 80, "policy": "alert", "steps": [70, 85, 100]}'::jsonb),
  ('alerts', '{"spike_factor": 2, "fail_streak": 3, "calls_spike_factor": 3}'::jsonb)
on conflict (key) do nothing;

alter table public.ai_jobs add column if not exists approved_until timestamptz;   -- for a table made by an earlier version of this file
alter table public.ai_jobs enable row level security;
alter table public.ai_usage enable row level security;
alter table public.ai_runs enable row level security;
alter table public.ai_job_log enable row level security;
alter table public.ai_settings enable row level security;
-- no policy for anon / authenticated on purpose: service role only (the API checks site staff)

-- a call under an id nobody registered appears on the screen at once, under "unassigned operations"
create or replace function public.ai_register_unknown() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.job_id is not null and not exists (select 1 from public.ai_jobs where id = new.job_id) then
    insert into public.ai_jobs (id, name, status, provider, model, kind, trigger, description)
    values (new.job_id, new.job_id, 'unassigned', new.provider, new.model, 'on_demand', 'unknown', 'נרשם אוטומטית: הגיעה קריאה עם מזהה שלא היה ברשימה')
    on conflict (id) do nothing;
  end if;
  if new.job_id is not null and new.source <> 'backfill' then
    update public.ai_jobs set last_run_at = greatest(coalesce(last_run_at, new.at), new.at) where id = new.job_id and new.at > now() - interval '1 day';
  end if;
  return new;
end $$;
drop trigger if exists ai_usage_register on public.ai_usage;
create trigger ai_usage_register after insert on public.ai_usage for each row execute function public.ai_register_unknown();

-- the dashboard's numbers, per Israel day / job / provider / model
drop view if exists public.ai_usage_day;
create view public.ai_usage_day with (security_invoker = true) as
  select (at at time zone 'Asia/Jerusalem')::date as day, job_id, provider, model,
         sum(coalesce(calls, 0)) as calls, count(*) filter (where calls is null) as calls_unknown,
         sum(coalesce(in_tokens, 0)) as in_tokens, sum(coalesce(out_tokens, 0)) as out_tokens,
         sum(coalesce(cache_read, 0)) as cache_read, sum(coalesce(cache_write, 0)) as cache_write,
         count(*) filter (where in_tokens is null and out_tokens is null and units is null) as tokens_unknown,
         -- money actually billed per call, and apart from it the API value of what the Claude subscription covered
         sum(cost_usd) filter (where cost_basis is distinct from 'subscription') as cost_usd,
         sum(cost_usd) filter (where cost_basis = 'subscription') as sub_usd,
         count(*) filter (where cost_usd is null) as cost_unknown,
         count(*) filter (where status = 'error') as errors, sum(coalesce(duration_ms, 0)) as duration_ms
  from public.ai_usage group by 1, 2, 3, 4;

-- the history of the pg_cron jobs (real runs, from cron.job_run_details)
create or replace function public.ai_cron_runs(p_days int default 31)
returns table (jobname text, day date, runs bigint, failed bigint, last_at timestamptz)
language sql security definer set search_path = public, cron as $$
  select j.jobname::text, (d.start_time at time zone 'Asia/Jerusalem')::date, count(*), count(*) filter (where d.status <> 'succeeded'), max(d.start_time)
  from cron.job_run_details d join cron.job j on j.jobid = d.jobid
  where d.start_time > now() - make_interval(days => greatest(1, least(p_days, 93)))
  group by 1, 2
$$;
create or replace function public.ai_cron_jobs()
returns table (jobname text, schedule text, active boolean)
language sql security definer set search_path = public, cron as $$
  select jobname::text, schedule::text, active from cron.job
$$;
-- the real scheduler: the control center changes a pg_cron job's schedule or turns it on / off (cron.alter_job)
create or replace function public.ai_set_pg_cron(p_jobname text, p_schedule text default null, p_active boolean default null)
returns text language plpgsql security definer set search_path = public, cron as $$
declare v_id bigint;
begin
  select jobid into v_id from cron.job where jobname = p_jobname;
  if v_id is null then raise exception 'pg_cron job % not found', p_jobname; end if;
  if p_schedule is not null and p_schedule !~ '^[0-9*/,\- ]+$' then raise exception 'bad schedule'; end if;
  perform cron.alter_job(job_id := v_id, schedule := p_schedule, active := p_active);
  return (select schedule || case when active then '' else ' (off)' end from cron.job where jobid = v_id);
end $$;
revoke all on function public.ai_cron_runs(int) from public, anon, authenticated;
revoke all on function public.ai_cron_jobs() from public, anon, authenticated;
revoke all on function public.ai_set_pg_cron(text, text, boolean) from public, anon, authenticated;
grant execute on function public.ai_cron_runs(int) to service_role;
grant execute on function public.ai_cron_jobs() to service_role;
grant execute on function public.ai_set_pg_cron(text, text, boolean) to service_role;

-- the finance agents wrote their cost per run before this file existed (fin_agent_runs.details.cost_usd / triage_usd).
-- They become ai_usage rows once (dedupe key fin:<run id>), until the moment the server started recording each call
-- itself, so nothing is counted twice. Tokens were not kept per run: they stay "missing".
create or replace function public.ai_backfill_finance() returns int language plpgsql security definer set search_path = public as $$
declare v_until timestamptz; v_n int;
begin
  select coalesce(min(at), now()) into v_until from public.ai_usage where source = 'server' and job_id like 'KG-FIN-%';
  insert into public.ai_usage (at, job_id, provider, model, feature, calls, cost_usd, cost_basis, status, run_id, reason, source, meta)
  select r.started_at,
         case r.trigger when 'upload' then 'KG-FIN-APP' when 'manual' then 'KG-FIN-APP' when 'whatsapp' then 'KG-FIN-WHATSAPP'
                        when 'cron' then 'KG-FIN-NIGHTLY' when 'backfill' then 'KG-FIN-NIGHTLY' else 'KG-FIN-SCANTICK' end,
         'anthropic', null, case r.agent when 'ocr' then 'ocr' else 'triage' end, null,
         round((coalesce((r.details->>'cost_usd')::numeric, 0) + coalesce((r.details->>'triage_usd')::numeric, 0)), 6),
         'reported', case when coalesce(r.errors, 0) > 0 then 'error' else 'ok' end, r.id::text,
         'יובא מהיסטוריית סוכני הנהלת החשבונות (' || coalesce(r.trigger, '?') || ')', 'backfill',
         jsonb_build_object('dedupe', 'fin:' || r.id::text, 'processed', r.processed)
  from public.fin_agent_runs r
  where r.agent in ('ocr', 'collector') and r.started_at < v_until
    and (coalesce((r.details->>'cost_usd')::numeric, 0) + coalesce((r.details->>'triage_usd')::numeric, 0)) > 0
  on conflict ((meta->>'dedupe')) where meta ? 'dedupe' do nothing;
  get diagnostics v_n = row_count;
  -- what each quick mail / WhatsApp / Drive check found (processed = new documents). The scan tick fires every minute and
  -- records no run of its own (pg_cron's history counts the ticks), so these rows are its only "did it find anything"
  -- signal: the "runs often, finds little" recommendation reads them. Kept 62 days.
  insert into public.ai_runs (at, job_id, outcome, effect, run_id, why)
  select r.started_at, 'KG-FIN-SCANTICK', case when coalesce(r.errors, 0) > 0 then 'failed' else 'ran' end,
         coalesce(r.processed, 0), 'fin:' || r.id::text, 'סבב איסוף מהיר של הנהלת החשבונות'
  from public.fin_agent_runs r
  where r.agent = 'collector' and r.trigger = 'quick' and r.started_at > now() - interval '35 days'
    and not exists (select 1 from public.ai_runs x where x.run_id = 'fin:' || r.id::text);
  delete from public.ai_runs where run_id like 'fin:%' and at < now() - interval '62 days';
  return v_n;
end $$;
revoke all on function public.ai_backfill_finance() from public, anon, authenticated;
grant execute on function public.ai_backfill_finance() to service_role;
select public.ai_backfill_finance();
