// Row builders that mirror WorkTrack's own snapshot()/loadAll() shapes
// (https://ebinxavierjose.github.io/worktrack/, inline script). Keep them in sync with the app.
import { randomUUID } from 'node:crypto';

export const DEFAULT_STATUSES = [
  { id: 's1', name: 'To Do', done: false },
  { id: 's2', name: 'In Progress', done: false },
  { id: 's3', name: 'In Review', done: false },
  { id: 's4', name: 'Blocked', done: false },
  { id: 's5', name: 'Done', done: true },
];
export const PRIORITIES = ['urgent', 'high', 'normal', 'low', 'none'];

const iso = (ms) => new Date(ms).toISOString();
export const idNum = (id) => parseInt(String(id).replace(/\D/g, ''), 10) || 0;

// App: nextId=()=>'CU-'+(Math.max(100,...S.tasks.map(t=>idNum(t.id)))+1)
export function nextTaskId(tasks) {
  return 'CU-' + (Math.max(100, ...tasks.map((t) => idNum(t.id))) + 1);
}

export function resolveStatus(statuses, wanted) {
  const w = String(wanted).trim().toLowerCase();
  return statuses.find((s) => s.id.toLowerCase() === w) || statuses.find((s) => s.name.toLowerCase() === w) || null;
}

export function newTaskRow(userId, id, { title, status, project, priority = 'normal', parentId = null }, now) {
  return {
    user_id: userId, id, parent_id: parentId, title, description: '', status, priority,
    project, tags: [], url: '', start_date: null, due_date: null, estimate: 0,
    created_at: iso(now), updated_at: iso(now),
  };
}

// App: log(t,e){e.id=uuid();e.at=now();...}; stored as {id,user_id,task_id,at,type,data}
export function activityRow(userId, taskId, type, data, now) {
  return { id: randomUUID(), user_id: userId, task_id: taskId, at: iso(now), type, data };
}

export function commentRow(userId, taskId, text, now) {
  return { id: randomUUID(), user_id: userId, task_id: taskId, text, created_at: iso(now), edited_at: null };
}

// Manual entry, as in the app's "Add time" form: {start,end,note,manual:true} + activity {type:'time',mins,manual:true}
export function timeEntryRow(userId, taskId, startMs, endMs, note) {
  if (!(endMs > startMs)) throw new Error('End must be after start');
  return { id: randomUUID(), user_id: userId, task_id: taskId, started_at: iso(startMs), ended_at: iso(endMs), note: note || '', manual: true };
}

// "1h30m", "90m", "1.5h", "45" (minutes) -> ms
export function parseDuration(s) {
  const str = String(s).trim().toLowerCase();
  if (/^\d+(\.\d+)?$/.test(str)) return Math.round(parseFloat(str) * 60000);
  const m = str.match(/^(?:(\d+(?:\.\d+)?)h)?\s*(?:(\d+)m)?$/);
  if (!m || (!m[1] && !m[2])) throw new Error(`Bad duration "${s}" (use e.g. 1h30m, 45m, 1.5h)`);
  return Math.round((parseFloat(m[1] || 0) * 60 + parseInt(m[2] || 0, 10)) * 60000);
}

export function fmtDur(ms) {
  const mins = Math.round(ms / 60000);
  const h = Math.floor(mins / 60), m = mins % 60;
  return h ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

// Local date/time -> epoch ms. date "YYYY-MM-DD", time "HH:MM"
export function localMs(date, time) {
  const ms = new Date(`${date}T${time}`).getTime();
  if (Number.isNaN(ms)) throw new Error(`Bad date/time "${date} ${time}"`);
  return ms;
}
export const todayStr = (ms = Date.now()) => new Date(ms).toLocaleDateString('en-CA');
