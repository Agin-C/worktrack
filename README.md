# WorkTrack

A personal task and time tracker in one page (`index.html`). You can browse your tasks as a list or as a board, track time on them, and see reports. Data is stored per account in Supabase (`settings`, `tasks`, `comments`, `time_entries`, `activity`), and the page runs straight from GitHub Pages.

`cli/` holds `wt`, a command-line client that reads and writes the same tables. See [cli/README.md](cli/README.md).

## What it does

- **Tasks:** subtasks, priorities, projects, tags, start and due dates, estimates, a description and a URL. Comments and an activity history are kept on each task.
- **Views:** a list with grouping, sorting, filters and column layouts, and a board you can drag cards across.
- **Relationships:** link tasks as *Related to*, *Blocks* or *Waiting on*. You can also move a task under a parent or back to the top level. A task waiting on an open task shows a **Blocked** tag.
- **Timer:**
  - One timer runs at a time, with Start, Pause, Resume and Stop.
  - Starting it on another task stops the one that's running.
  - You can also add time by hand, as manual entries.
- **Reports:** time by task, or as a timeline, over a date range.
- **Settings:** statuses (fully customisable), automations, projects, appearance and a JSON export.

## Automations (Settings → Automations)

A rule reads: **When** *trigger* **and the task is in** *status* **→** *action*. You can turn each rule on or off, reorder rules and delete them. When several rules match, the first one in the list runs. A status change made by a rule doesn't set off other rules.

| Trigger | What the rule can do |
|---|---|
| The timer starts or resumes | Move the task to a status (e.g. To Do → In Progress) |
| The timer is paused | Move the task to a status (e.g. In Progress → Paused) |
| The timer is stopped | Move the task to a status |
| You start a timer on another task | The running timer stops; move that task to a status (e.g. → Paused) |
| The daily stop ends the timer | Move the task to a status |
| The task moves to a status | Start, pause or stop its timer |

**Always on:** moving a task to a closed status (like Done) stops its timer.

**Daily stop (off by default):** this stops the running timer every day at a set time. The time logged ends at that hour, even if WorkTrack was closed then.

**New accounts start with these rules:**
- "Starts in To Do → In Progress", turned on.
- "Starts in Paused → In Progress", turned off.
- "Paused in In Progress → Paused", turned off.
- "Daily stop → Paused", turned off.

New accounts also get a **Paused** status.

**Stored as:** `settings.auto` = `{ rules: [{ id, on, when, from, to }], stopOn, stopAt }`.
- `when` is one of `start | pause | stop | switch | daily | enter`.
- For `enter`, `from` is the status the task moves to, and `to` is `start | pause | stop`.
- For the other triggers, `from` is the status the task must be in (`''` means any status), and `to` is the status to move it to.
- The older `on / from / to` keys are kept, so older copies of the page still work.

## Changelog

Add an entry here with every change: the date, what changed for users, and anything stored differently.

### 2026-12-03: Easier to read, and works with the keyboard and screen readers
- **Status pills** (in the drawer, the list and the board) now use a soft tint of the status colour with darker text, instead of white on a solid colour. This works for custom status colours too.
- **Contrast:**
  - Grey labels, red "overdue" and "Waiting on" text, amber "due today" text, priority text, placeholders and the purple buttons now all reach 4.5:1 in light and dark.
  - An overdue due date also says **Overdue**, so the colour isn't the only signal.
- **Keyboard and screen readers:**
  - The task drawer is announced as a dialog named after the task. Opening it moves focus into it, the page behind it can't be reached while it's open, and closing it returns focus to where you were.
  - Esc in a drawer field leaves the field; a second Esc closes the drawer.
  - Subtask rows, related tasks, the parent link and activity links open with Enter.
  - Section titles are real headings, the "saved/moved" notices are read out, and timer and subtask controls name their task.
  - Every button and link shows a focus ring.
- **Phones:** subtask and time-log rows stack (title on one line, details below), so the drawer no longer scrolls sideways.
- Nothing is stored differently.

### 2026-12-03: Roomier task view
- **New layout for the task drawer:** the title, description, subtasks, relationships and time log sit in the main column. The timer and the task details (status, priority, project, tags, dates, parent) move to a side panel on the right. Comments and activity sit below the main column.
- **Adapts to width:**
  - On a phone or a narrow window, everything stacks in one column, with the details card right under the title.
  - The default drawer is wider and shows two columns.
  - Full view on a wide screen adds a third column for comments and activity.
  - A larger text size switches to the stacked layouts sooner.
- **Fixes:**
  - The details grid no longer breaks around Parent task.
  - Long titles now wrap instead of being cut off.
  - The breadcrumb always keeps the task IDs visible.
- Nothing is stored differently.

### 2026-12-01: One timer again, status rules, optional daily stop (`single-timer`)
- **Reverts per-task timers** (251ba9c): only one timer runs at a time, as before. `settings.timer` is back to `{ taskId, running, segStart, session }`.
- **Status rules:** the Automations card now holds a list of rules, as described above.
- **Daily stop is off by default.** It now applies only to the running timer, and the status move it makes is now a rule.
- **One-time upgrade when settings saved by the per-task version first load:**
  - If several timers were running, the one started last keeps running. The others are stopped and their time is logged, with a notice.
  - The "Timer runs" status flag is removed.
  - The old `pauseTo` and `stopTo` settings become rules that start turned off, and the daily stop is turned off.
  - A Paused status that already exists is kept.
- **CLI:** the `wt timer` commands and the rule handling live in the author's local copy of `wt` for now. The `cli/` folder in this repo has no timer commands, so this change doesn't affect it.

### 2026-12-01: Task relationships (PR #4)
- Related to, Blocks and Waiting on links, set from the task drawer.
- Tasks can be moved under a parent or back to the top level.
- A Blocked tag shows in the list and on the board.
- Stored as `activity` rows of type `linked` and `unlinked` on both tasks. No schema change.

### 2026-12-01: Per-task timers, Paused status, daily stop (in PR #4, reverted above)
- Several timers could run at once, with a "Timer runs" flag on each status, a Paused status, and a daily stop at 19:00 that was on by default.

### 2026-12-01: Board view (PR #2)
- Board layout for Tasks: columns follow the list's grouping (status by default), and you drag cards between them.

### 2026-12-01: `wt` command-line client (PR #1)
- `cli/`: list, show, add, status, comment, log and time from the terminal.

### 2026-11-30: First version
- Single-page app with tasks, list view, timer, reports and settings, backed by Supabase.
