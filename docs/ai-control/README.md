# AI control center (`/admin` → "בקרת AI ועלויות")

One screen that shows what every AI and paid-API operation costs, how often it runs, and lets the owner change that.
Four views: dashboard, recommendations, activity log, budget and alerts.

## How the numbers get in

| Source | How it is recorded | Cost basis |
|---|---|---|
| Server functions (`api/[fn].js`) | `withJob()` names the job for the request; `trackFetch` records every call to Anthropic, OpenAI, Google, Meta and others | `list_price` (Claude), `estimate` (images, video, audio) |
| Accounting history | `ai_backfill_finance()` imports `fin_agent_runs` (costs and quick-scan results) | as reported by the finance agent |
| GitHub weekly articles | `scripts/ai-control/gate.mjs` asks before the run; `track-preload.mjs` records the calls | `list_price` |
| Office computer (Claude Code) | `scripts/ai-usage-collector.mjs` reads the token counts in `~/.claude/projects/**/*.jsonl`. Numbers only, no text | `subscription`: shown as "API value", never added to money totals |
| Anything unknown | A row with an unknown job id creates the job automatically as **לא משויך** (unassigned), with an alert | — |

A price the code does not know is saved as `null` and shown as missing ("—"), never as 0. A newer model version is not
priced as its parent (`claude-opus-5-6` stays unknown until it is added to `TOKEN_PRICES` in
`src/lib/aiControl/logic.js`).

## The first screen: one list of projects

"סיכום לפי פרויקט" (`projectUsage` in `src/lib/aiControl/logic.js`) shows calls, tokens and money per project for today, this
week or this month, in three parts that are never added together: projects billed per call (API), Claude Code work, which the
subscription covers, and APIs that are free or have a plan of their own. Every project in the registry is there: one that is not
measured says so ("לא נמדד") with its runs a month by schedule, and one that is measured and idle shows 0 since the recording began. Manual Claude Code sessions are split by folder; `FOLDER_PROJECT` gives a folder its project name, and a
folder that is not there shows under its own name. "לפחות" (at
least) marks counts that include the imported finance history, which kept the cost but not the number of calls.

## Credits left

Anthropic has no report of the credit balance, only the Billing page. The owner copies it once (`ai_settings.credits`), and
`creditsState` takes every hour of the bill since then off it. The plan's monthly API credits, if they were claimed, are spent
first and start anew on their day of the month. The end date is the balance divided by the last 7 days' daily average: an estimate.
The balance is kept true by a scheduled task of the Claude app on the office computer: it opens the Billing page, reads it and runs
`node scripts/ai-control/send-balance.mjs 3.80` (`--plan 71.50` for what is left of the plan's credits), which replaces the balance,
so purchases show up too. If no reading came for 3 days, the screen offers to type it in. If the bill did not arrive, the screen says "לא ידוע".

## The real bill

What our code measures is only part of the money. `server/_ai-billing.js` reads the Claude API bill of the whole organization
from Anthropic (Usage and Cost Analytics API, beta) for today, this week and this month, by API key, and keeps it for 10 minutes.
`withBill` compares it with what was measured: the difference is the row "חויב ולא דווח" (billed, and no project reported it). When
the bill is there, the budget, the alerts and the forecast use it too.

- The first panel (`Bill`) shows today, this week and this month side by side, one row per project, and the days of the month
  (Israeli days, from hourly rows). `KEY_PROJECT` in `logic.js` turns a key's name into its project; a key that is not there goes by its
  own name. `ANTHROPIC_ADMIN_KEY` may also be a personal key with the Organization scope, if its owner is an admin.
- The spend calendar (`SpendCalendar.jsx`) sits under the savings panel when the bill comes from the analytics report. It asks for one month at a
  time (action `spend`, `readSpendMonth`: hourly rows by key, added up to Israeli days and projects) and adds up any span and any projects
  in the browser (`spendBetween`). No sum is shown while a month of the span is missing. It goes back to 1.2026, at most 12 months.
- Under the calendar, `SpendDetail.jsx` says what the chosen days and projects went to (action `spend-detail`, spans of up to 93 days).
  Anthropic gives the models, token kinds and calls (`readSpendDetail`). The operations and their schedules come from our own
  `ai_usage` rows (`spendOps`), and the money nobody reported is written as unknown. The hours of the day hint at a schedule in a project
  that does not report. `cheaperModels` prices the same tokens on the newer model of the family and on one step down: estimates only.
- An account that gets 404 for that report is read from the older `cost_report` (billed money, whole UTC days, by model) and
  `usage_report/messages` (tokens by hour, key and model). Each billed day is divided between the keys by their tokens at list price;
  the days Anthropic has not billed yet stand at list price, and the screen says so.
- It needs `ANTHROPIC_ADMIN_KEY` in Vercel. Without it, or when Anthropic refuses, the total says "לא ידוע" and the measured part is shown
  as a part, never as the spend. The notice names the report and the HTTP status of each refusal.
- The bill arrives some hours late, after discounts and before credits. The invoice is what counts.
- An individual Console account gets no report at all (Anthropic's docs: it "must first set up an organization"). Its owner downloads the
  file of the Cost page and uploads it ("העלאת קובץ העלויות"): `parseCostFile` finds the columns by name (Anthropic does not document
  them) and shows the total before saving, `bill_import` in `ai_settings` keeps 100 days, and `importedBill` gives it the shape of `readBill`.
  A day of a new file replaces the same day. The bill from the API, once it arrives, always wins over the file.
- The bill table shows the last whole day, the last 7 days, this month and the previous month (`billDates`). Under it, `Savings` (`savingOptions`)
  lists one cheaper model per project and model, with an estimated saving; ticking one only recalculates, it changes no model.
  It reads the last 7 days (the saving is shown per month at that pace), so a switch already made is listed as done and not proposed again.
- While Anthropic sends nothing, the month's sums can also be copied by hand ("הזנת הסכום מהחיוב", stored in `ai_settings` as `manual_bill`,
  for that month only). `monthSpend` picks what the top of every view shows: the bill, else the copied sum, else "לא ידוע". The budget and
  the alerts do not use the copied sum.
- A click on a project opens `UseDetail`: its tokens by kind, by model, and its operations.
- It covers the one organization the key belongs to. OpenAI, Gemini and the Claude subscription are billed elsewhere.
- Splitting by project is as fine as the keys are: projects that share a key are one row.

## The detail screen, and the recommended model

Three cards (today, week, month) show the subscription's API value and the money paid side by side; a click sets the period
of the whole screen. "על מה זה הולך" ranks the jobs in two groups with separate scales, because the two kinds of dollars are
never added up. Each job shows the models it used in the last 30 days (share by value) and the one to move to.

The recommended model is `MODEL_CHOICE` in `src/lib/aiControl/logic.js`: a judgement per job, with its reason. Update it when a
job or the model line-up changes. The saving is an estimate: the same measured tokens at the recommended model's price. It is
not a promise about quality, and it does not lower the number of tokens. Nothing switches a model by itself.

## How the controls reach the real scheduler

| Trigger | What "pause" or "change frequency" does |
|---|---|
| `pg_cron` (finance scan tick, social publish, DM queue) | Changes the job in pg_cron through `ai_set_pg_cron` (`cron.alter_job`). If saving fails afterwards, pg_cron is put back. |
| `vercel_cron`, `github_actions` | The cron itself stays; the gate (`gate()` in `server/_ai-usage.js`, `gate.mjs` in workflows) skips runs that are paused or not due yet. The gate fails open: if the control center cannot be reached, the job runs as before. |
| `windows_task` | The collector turns the Windows task on or off with `schtasks` on its next run (skip with `--no-control`). |
| `claude_scheduled` | Report only. These are changed in the Claude app. |
| `webhook`, `on_demand` | Runs come from people or outside services. Quotas and budget apply; frequency does not. |

Critical jobs (accounting intake, WhatsApp documents, the nightly check) are never paused by a budget policy. Pausing
or stopping one by hand needs a ticked confirmation; the server refuses without it (409).

Nothing is changed automatically. Every recommendation has a button, and every change goes through the same preview
(current against new frequency, monthly use before and after, saving, impact) and is written to `ai_job_log`.

## Setup (owner only)

1. Run `supabase/ai_control.sql` in the Supabase SQL editor (after `site_staff.sql` and `finance.sql`).
2. Add `AI_CONTROL_SECRET` (any long random string) in Vercel and as a GitHub Actions secret. Without it the screen
   works, but the workflows and the collector cannot report.
3. For the real Claude bill: an organization admin creates an Admin key at https://platform.claude.com/keys/admin-keys and saves
   it in Vercel as `ANTHROPIC_ADMIN_KEY` (Production), then redeploys. The key can manage the organization: only in Vercel.
4. On the office computer, create `~/.ai-control/config.json`:
   `{ "url": "https://www.kurkoos-group.co.il", "secret": "<the same secret>" }`.
   Try `node scripts/ai-usage-collector.mjs --dry`, then run it without `--dry`. Running it on a schedule is optional
   and is the owner's decision.

## Not covered yet

- **Afik HaNahal** (`AF-*` jobs) sends its calls to `/api/ai-control` (`lib/ai-control.js` in its repo) once `AI_CONTROL_SECRET` is set
  in its own Vercel project. Not measured: property texts the browser sends straight to the Render server.
- **Claude tasks in the cloud** (`CL-*`: Solaya, SEO, news posts, the daily reel, the meetings page) are listed by hand from the
  first 20 tasks the cloud scheduler returns (2026-12-23); older ones may be missing. It shows when a task ran, not its tokens.
  A new cloud task has to be added to the registry.
- **Solaya's chatbot** (`SO-*` jobs, repo `Yogevkidar1985/solaya-chatbot`) sends its calls (`src/lib/ai-control.ts` there) once
  `AI_CONTROL_SECRET` is set in its own Vercel project. It only reports: pausing or rescheduling here does not reach it. Questions its
  own checks send through `/api/chat/debug` go to `SO-CHAT-TEST`, apart from real chats. Its older days have no operation, only the bill's models.
- **Video scripts** (`KG-VIDEO-LOCAL`): `video/ai_report.py`, imported once by each script, reports calls, characters and tokens. It
  needs `AI_CONTROL_SECRET` or `~/.ai-control/config.json`; without them the script runs and nothing is sent. A new script needs the import.
- **Who reports**: `connections` in `logic.js` compares the bill with the reports, hour by hour, for the projects in `CONNECTED`
  (`registry.js`). A project that is billed and silent shows as "לא מדווח" with the fix. A new project on the bill has to be added there.
- The **IBI report** (`EX-IBI-REPORT`, a Make scenario).
- The OpenAI and Gemini bills are not read: for them the totals come from the calls the code records.

## Files

| File | What it holds |
|---|---|
| `supabase/ai_control.sql` | Tables `ai_jobs`, `ai_usage`, `ai_runs`, `ai_job_log`, `ai_settings`; the pg_cron functions |
| `src/lib/aiControl/registry.js` | Every known job, with its id, trigger and provider |
| `src/lib/aiControl/logic.js` | Prices, cron math, totals, alerts, recommendations, projections |
| `server/_ai-usage.js` | `withJob`, `trackFetch`, `gate` |
| `server/ai-control.js` | The API behind the screen |
| `src/pages/admin/AiControlTab.jsx` | The screen |
| `scripts/ai-control-tests.mjs` | Tests: `node scripts/ai-control-tests.mjs` |
