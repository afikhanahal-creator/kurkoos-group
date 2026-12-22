-- Google Business Profile and TikTok, straight from the content engine (2026-12-22). Additive: safe to run more than once, and
-- the function of before this change keeps working after it. Run it before deploying supabase/functions/social.
alter table public.social_accounts drop constraint if exists social_accounts_network_check;
alter table public.social_accounts add constraint social_accounts_network_check check (network in ('facebook','instagram','tiktok','youtube','google'));
-- where the button of a Google post leads
alter table public.social_queue add column if not exists link text;
