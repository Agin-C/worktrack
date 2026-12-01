-- WorkTrack: reminders
-- Run once in Supabase → SQL Editor → New query → Run. Safe to re-run.
-- Until this has run, the app keeps working; the Reminders page shows a notice.

create table if not exists public.reminders (
  id           uuid primary key,
  user_id      uuid not null default auth.uid() references auth.users on delete cascade,
  task_id      text,                                  -- null = general reminder (not linked to a task)
  title        text not null default '',              -- empty = show the task's title
  note         text not null default '',
  remind_at    timestamptz not null,                  -- scheduled time (the next occurrence for repeats)
  snooze_until timestamptz,                           -- when snoozed, fires at this time instead
  anchor       text check (anchor in ('due')),        -- 'due' = follows the task's due date
  anchor_days  integer not null default 0,            -- days before the due date
  anchor_time  text,                                  -- 'HH:MM', local time on that day
  repeat       text not null default 'none'
               check (repeat in ('none','daily','weekdays','weekly','monthly')),
  status       text not null default 'pending' check (status in ('pending','done')),
  fired_at     timestamptz,                           -- when a notification was last shown (stops repeats across tabs/devices)
  done_at      timestamptz,
  created_at   timestamptz not null default now(),
  foreign key (user_id, task_id) references public.tasks (user_id, id) on delete cascade
);

create index if not exists reminders_due_idx  on public.reminders (user_id, status, remind_at);
create index if not exists reminders_task_idx on public.reminders (user_id, task_id);

alter table public.reminders enable row level security;
drop policy if exists "own rows" on public.reminders;
create policy "own rows" on public.reminders for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.reminders from anon;
grant select, insert, update, delete on public.reminders to authenticated;
