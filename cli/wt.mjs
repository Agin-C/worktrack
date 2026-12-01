#!/usr/bin/env node
// wt — command-line client for WorkTrack. Signs in to its Supabase project as you
// and reads/writes the same tables the web app uses. Run `wt help`.
import { createClient } from '@supabase/supabase-js';
import { parseArgs } from 'node:util';
import { createInterface } from 'node:readline';
import { mkdirSync, readFileSync, writeFileSync, rmSync, existsSync, chmodSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_STATUSES, PRIORITIES, nextTaskId, resolveStatus, newTaskRow, activityRow,
  commentRow, timeEntryRow, parseDuration, fmtDur, localMs, todayStr,
} from './lib/rows.mjs';

// Same public project URL + publishable key the web page ships with.
const SB_URL = 'https://owhyehxnkhyszcqxuueb.supabase.co';
const SB_KEY = 'sb_publishable_kaQW32w3WCOOp9X7jKUZ9w_959dKnKB';

const CONF_DIR = process.env.WORKTRACK_CONFIG_DIR || join(homedir(), '.config', 'worktrack');
const SESSION_FILE = join(CONF_DIR, 'session.json');

// File-backed auth storage. supabase-js writes the rotated refresh token back through setItem.
const fileStorage = {
  read() { try { return JSON.parse(readFileSync(SESSION_FILE, 'utf8')); } catch { return {}; } },
  write(obj) {
    mkdirSync(CONF_DIR, { recursive: true, mode: 0o700 });
    writeFileSync(SESSION_FILE, JSON.stringify(obj), { mode: 0o600 });
    chmodSync(SESSION_FILE, 0o600);
  },
  getItem(k) { return this.read()[k] ?? null; },
  setItem(k, v) { const o = this.read(); o[k] = v; this.write(o); },
  removeItem(k) { const o = this.read(); delete o[k]; this.write(o); },
};

const sb = createClient(SB_URL, SB_KEY, {
  auth: { storage: fileStorage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false },
});

const HELP = `wt — WorkTrack from the command line

  wt login                         sign in (prompts for email and hidden password)
  wt logout | wt whoami

  wt statuses                      statuses and projects from your settings
  wt list [--status S] [--project P] [--all] [--json]
                                   tasks (done ones hidden unless --all or --status)
  wt show <id> [--json]            one task with comments, time and activity
  wt add <title> [--project P] [--status S] [--priority urgent|high|normal|low|none] [--parent ID]
  wt status <id> <status>          move a task (status name or id, e.g. "In Progress" or s2)
  wt comment <id> <text>           add a comment
  wt log <id> <duration> [--date YYYY-MM-DD] [--start HH:MM] [--note TEXT]
  wt log <id> --from HH:MM --to HH:MM [--date YYYY-MM-DD] [--note TEXT]
                                   add a manual time entry (duration: 1h30m, 45m, 1.5h)
  wt time [--since YYYY-MM-DD] [--until YYYY-MM-DD] [--json]
                                   time logged per task in a date range (default: today)

After writing from here, refresh the WorkTrack tab before editing the same task there:
an open tab keeps its old copy and can overwrite the row on its next save.`;

const die = (msg) => { console.error('wt: ' + msg); process.exit(1); };

async function session() {
  const { data, error } = await sb.auth.getSession();
  if (error) die(error.message);
  if (!data.session) die('not signed in — run `wt login`');
  return data.session;
}

async function fetchAll(table, build = (q) => q) {
  let out = [];
  for (let f = 0; ; f += 1000) {
    const { data, error } = await build(sb.from(table).select('*')).range(f, f + 999);
    if (error) die(`${table}: ${error.message}`);
    out = out.concat(data);
    if (data.length < 1000) return out;
  }
}

async function settings() {
  const [s] = await fetchAll('settings');
  return {
    statuses: s?.statuses?.length ? s.statuses : DEFAULT_STATUSES,
    projects: s?.projects?.length ? s.projects : [],
  };
}

async function getTask(id) {
  const { data, error } = await sb.from('tasks').select('*').eq('id', id).maybeSingle();
  if (error) die(error.message);
  if (!data) die(`no task ${id}`);
  return data;
}

async function insert(table, rows) {
  const { error } = await sb.from(table).insert(rows);
  if (error) die(`${table}: ${error.message}`);
}

async function touch(uid, id, now) {
  const { error } = await sb.from('tasks').update({ updated_at: new Date(now).toISOString() }).eq('user_id', uid).eq('id', id);
  if (error) die(error.message);
}

function prompt(question, hidden = false) {
  return new Promise((resolve) => {
    const rl = createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (hidden) {
      rl._writeToOutput = (s) => { if (s.includes(question)) process.stdout.write(s); };
    }
    rl.question(question, (ans) => { rl.close(); if (hidden) process.stdout.write('\n'); resolve(ans); });
  });
}

const pad = (s, n) => (String(s).length > n ? String(s).slice(0, n - 1) + '…' : String(s).padEnd(n));

const cmds = {
  help() { console.log(HELP); },

  async login() {
    if (!process.stdin.isTTY) die('login needs an interactive terminal');
    const email = (await prompt('Email: ')).trim();
    const password = await prompt('Password: ', true);
    const { data, error } = await sb.auth.signInWithPassword({ email, password });
    if (error) die(error.message);
    console.log(`Signed in as ${data.user.email}. Session saved to ${SESSION_FILE}`);
  },

  async logout() {
    await sb.auth.signOut().catch(() => {});
    if (existsSync(SESSION_FILE)) rmSync(SESSION_FILE);
    console.log('Signed out.');
  },

  async whoami() {
    const s = await session();
    console.log(`${s.user.email} (${s.user.id})`);
  },

  async statuses() {
    await session();
    const { statuses, projects } = await settings();
    console.log('Statuses:');
    statuses.forEach((s) => console.log(`  ${pad(s.id, 6)} ${s.name}${s.done ? '  (done)' : ''}`));
    console.log('Projects:');
    projects.forEach((p) => console.log('  ' + p));
  },

  async list(_, o) {
    await session();
    const { statuses } = await settings();
    let tasks = await fetchAll('tasks');
    const byId = Object.fromEntries(statuses.map((s) => [s.id, s]));
    if (o.status) {
      const s = resolveStatus(statuses, o.status) || die(`unknown status "${o.status}"`);
      tasks = tasks.filter((t) => t.status === s.id);
    } else if (!o.all) tasks = tasks.filter((t) => !byId[t.status]?.done);
    if (o.project) tasks = tasks.filter((t) => (t.project || '').toLowerCase() === o.project.toLowerCase());
    tasks.sort((a, b) => parseInt(a.id.replace(/\D/g, ''), 10) - parseInt(b.id.replace(/\D/g, ''), 10));
    if (o.json) return console.log(JSON.stringify(tasks, null, 2));
    if (!tasks.length) return console.log('No tasks.');
    for (const t of tasks) {
      console.log(`${pad(t.id, 8)} ${pad(byId[t.status]?.name || t.status, 12)} ${pad(t.priority, 7)} ${pad(t.project || '', 18)} ${t.parent_id ? '↳ ' : ''}${t.title}${t.due_date ? `  (due ${t.due_date})` : ''}`);
    }
  },

  async show([id], o) {
    if (!id) die('usage: wt show <id>');
    await session();
    const t = await getTask(id);
    const q = (tbl) => fetchAll(tbl, (b) => b.eq('task_id', id));
    const [comments, time, activity] = await Promise.all([q('comments'), q('time_entries'), q('activity')]);
    if (o.json) return console.log(JSON.stringify({ task: t, comments, time_entries: time, activity }, null, 2));
    const { statuses } = await settings();
    const total = time.reduce((s, e) => s + (Date.parse(e.ended_at) - Date.parse(e.started_at)), 0);
    console.log(`${t.id}  ${t.title}`);
    console.log(`  status ${statuses.find((s) => s.id === t.status)?.name || t.status} · priority ${t.priority} · project ${t.project || '-'}${t.parent_id ? ' · parent ' + t.parent_id : ''}`);
    if (t.due_date || t.start_date) console.log(`  start ${t.start_date || '-'} · due ${t.due_date || '-'}`);
    if (t.url) console.log(`  url ${t.url}`);
    if (t.description) console.log('\n' + t.description.replace(/<[^>]+>/g, ''));
    console.log(`\nTime: ${fmtDur(total)} in ${time.length} entr${time.length === 1 ? 'y' : 'ies'}`);
    time.sort((a, b) => a.started_at.localeCompare(b.started_at)).forEach((e) => {
      const s = new Date(e.started_at);
      console.log(`  ${s.toLocaleDateString('en-CA')} ${s.toTimeString().slice(0, 5)}  ${fmtDur(Date.parse(e.ended_at) - s)}${e.note ? '  ' + e.note : ''}`);
    });
    if (comments.length) {
      console.log('\nComments:');
      comments.sort((a, b) => a.created_at.localeCompare(b.created_at))
        .forEach((c) => { const d = new Date(c.created_at); console.log(`  ${d.toLocaleDateString('en-CA')} ${d.toTimeString().slice(0, 5)}  ${c.text}`); });
    }
  },

  async add(words, o) {
    const title = words.join(' ').trim();
    if (!title) die('usage: wt add <title>');
    const s = await session();
    const { statuses, projects } = await settings();
    const status = o.status ? (resolveStatus(statuses, o.status) || die(`unknown status "${o.status}"`)).id : statuses[0].id;
    const priority = o.priority || 'normal';
    if (!PRIORITIES.includes(priority)) die(`priority must be one of ${PRIORITIES.join(', ')}`);
    let project = o.project || projects[0] || '';
    if (o.parent) project = o.project || (await getTask(o.parent)).project;
    const now = Date.now();
    const id = nextTaskId(await fetchAll('tasks'));
    await insert('tasks', [newTaskRow(s.user.id, id, { title, status, project, priority, parentId: o.parent || null }, now)]);
    await insert('activity', [activityRow(s.user.id, id, 'created', {}, now)]);
    console.log(`Created ${id}: ${title}`);
  },

  async status([id, ...rest]) {
    const wanted = rest.join(' ');
    if (!id || !wanted) die('usage: wt status <id> <status>');
    const s = await session();
    const { statuses } = await settings();
    const to = resolveStatus(statuses, wanted) || die(`unknown status "${wanted}"`);
    const t = await getTask(id);
    if (t.status === to.id) return console.log(`${id} is already ${to.name}`);
    const now = Date.now();
    const { error } = await sb.from('tasks').update({ status: to.id, updated_at: new Date(now).toISOString() }).eq('user_id', s.user.id).eq('id', id);
    if (error) die(error.message);
    await insert('activity', [activityRow(s.user.id, id, 'status', { from: t.status, to: to.id }, now)]);
    console.log(`${id} → ${to.name}`);
  },

  async comment([id, ...words]) {
    const text = words.join(' ').trim();
    if (!id || !text) die('usage: wt comment <id> <text>');
    const s = await session();
    await getTask(id);
    const now = Date.now();
    const c = commentRow(s.user.id, id, text, now);
    await insert('comments', [c]);
    await insert('activity', [activityRow(s.user.id, id, 'comment_add', { cid: c.id, text }, now)]);
    await touch(s.user.id, id, now);
    console.log(`Comment added to ${id}`);
  },

  async log([id, dur], o) {
    if (!id) die('usage: wt log <id> <duration> | wt log <id> --from HH:MM --to HH:MM');
    const date = o.date || todayStr();
    let start, end;
    if (o.from || o.to) {
      if (!o.from || !o.to) die('give both --from and --to');
      start = localMs(date, o.from); end = localMs(date, o.to);
    } else {
      if (!dur) die('give a duration (e.g. 1h30m) or --from/--to');
      const ms = parseDuration(dur);
      if (o.start) { start = localMs(date, o.start); end = start + ms; }
      else if (date === todayStr()) { end = Date.now(); start = end - ms; }
      else die('for a past --date, also give --start HH:MM');
    }
    const s = await session();
    await getTask(id);
    const now = Date.now();
    const e = timeEntryRow(s.user.id, id, start, end, o.note);
    await insert('time_entries', [e]);
    await insert('activity', [activityRow(s.user.id, id, 'time', { mins: (end - start) / 60000, manual: true }, now)]);
    await touch(s.user.id, id, now);
    console.log(`Logged ${fmtDur(end - start)} on ${id} (${new Date(start).toLocaleString()} – ${new Date(end).toTimeString().slice(0, 5)})`);
  },

  async time(_, o) {
    await session();
    const since = localMs(o.since || todayStr(), '00:00');
    const until = localMs(o.until || o.since || todayStr(), '00:00') + 864e5;
    const [entries, tasks] = await Promise.all([fetchAll('time_entries'), fetchAll('tasks')]);
    const titles = Object.fromEntries(tasks.map((t) => [t.id, t.title]));
    const per = {};
    for (const e of entries) {
      const a = Math.max(Date.parse(e.started_at), since), b = Math.min(Date.parse(e.ended_at), until);
      if (b > a) per[e.task_id] = (per[e.task_id] || 0) + (b - a);
    }
    const rows = Object.entries(per).sort((x, y) => y[1] - x[1]);
    if (o.json) return console.log(JSON.stringify(rows.map(([id, ms]) => ({ id, title: titles[id], minutes: Math.round(ms / 60000) })), null, 2));
    if (!rows.length) return console.log('No time logged in that range.');
    rows.forEach(([id, ms]) => console.log(`${pad(fmtDur(ms), 9)} ${pad(id, 8)} ${titles[id] || ''}`));
    console.log(`${pad(fmtDur(rows.reduce((s, r) => s + r[1], 0)), 9)} total`);
  },
};

const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    json: { type: 'boolean' }, all: { type: 'boolean' }, help: { type: 'boolean', short: 'h' },
    status: { type: 'string' }, project: { type: 'string' }, priority: { type: 'string' }, parent: { type: 'string' },
    date: { type: 'string' }, start: { type: 'string' }, from: { type: 'string' }, to: { type: 'string' },
    note: { type: 'string' }, since: { type: 'string' }, until: { type: 'string' },
  },
});
const [cmd = 'help', ...args] = positionals;
const fn = o.help ? cmds.help : cmds[cmd];
if (!fn) die(`unknown command "${cmd}" — run \`wt help\``);
try { await fn(args, o); process.exit(0); } catch (e) { die(e.message); }
