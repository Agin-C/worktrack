-- WorkTrack: task types (Task / Bug) and the bug report fields
-- Run once in Supabase → SQL Editor → New query → Run. Safe to re-run.
-- Until this has run, the app keeps working: every task shows as a plain task and the bug fields are not saved.

alter table public.tasks add column if not exists type text;  -- 'task' or 'bug'; null = not set, and a task tagged "bug" counts as a bug
alter table public.tasks add column if not exists details jsonb not null default '{}'::jsonb;
  -- bug report: steps[], expected, actual, env[[name,value]], evidence[], severity, repro, foundIn, rootCause, fix, verifiedIn
  -- the bug's summary stays in tasks.description
