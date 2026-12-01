# wt — WorkTrack from the command line

A small Node CLI that signs in to WorkTrack's Supabase project as you and reads or writes the same
tables the web app uses (`settings`, `tasks`, `comments`, `time_entries`, `activity`). Every change also
writes the activity entry the app would write, so it shows up in the task's history.

## Setup

Needs Node 18 or newer and a WorkTrack account (create one in the web app).

```bash
cd cli
npm install
./wt.mjs login        # prompts for email and password (hidden)
```

The session (not the password) is saved to `~/.config/worktrack/session.json`, readable only by you.
Set `WORKTRACK_CONFIG_DIR` to keep it somewhere else. `npm link` puts `wt` on your PATH.

## Commands

| Command | What it does |
|---|---|
| `wt list [--status S] [--project P] [--all] [--json]` | Tasks; finished ones hidden unless `--all` or `--status` |
| `wt show <id> [--json]` | One task with its time entries and comments |
| `wt statuses` | Your statuses and projects |
| `wt add "<title>" [--project P] [--status S] [--priority urgent\|high\|normal\|low\|none] [--parent ID]` | Creates a task with the next `CU-n` id |
| `wt status <id> "In Progress"` | Moves a task (status name or id) |
| `wt comment <id> "<text>"` | Adds a comment |
| `wt log <id> 1h30m [--date YYYY-MM-DD] [--start HH:MM] [--note TEXT]` | Adds a manual time entry |
| `wt log <id> --from 10:00 --to 11:30 [--date …] [--note …]` | Same, by start and end time |
| `wt time [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--json]` | Time logged per task in a range (default today) |
| `wt whoami`, `wt logout` | |

Not supported yet: deleting, the live timer, editing other task fields, changing statuses/projects.

## Using it alongside the web app

Refresh the WorkTrack tab after making changes from the CLI. An open tab keeps its own copy of each
task, and if you then edit the same task there it saves that old copy over the CLI's change. Creating
tasks in a stale tab and the CLI at the same moment can also produce the same `CU-n` id.

## Keeping it in sync with the app

`lib/rows.mjs` mirrors the row shapes in `index.html` (`snapshot()` / `loadAll()`, `nextId()`, `log()`).
If those change, update it there. `npm test` checks the row builders.
