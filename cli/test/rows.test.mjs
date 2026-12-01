import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  nextTaskId, resolveStatus, DEFAULT_STATUSES, newTaskRow, activityRow, timeEntryRow, parseDuration, fmtDur,
} from '../lib/rows.mjs';

test('nextTaskId matches the app (min CU-101)', () => {
  assert.equal(nextTaskId([]), 'CU-101');
  assert.equal(nextTaskId([{ id: 'CU-105' }, { id: 'CU-99' }]), 'CU-106');
});

test('resolveStatus by id or name', () => {
  assert.equal(resolveStatus(DEFAULT_STATUSES, 'in progress').id, 's2');
  assert.equal(resolveStatus(DEFAULT_STATUSES, 'S5').name, 'Done');
  assert.equal(resolveStatus(DEFAULT_STATUSES, 'nope'), null);
});

test('task row has exactly the columns the app upserts', () => {
  const r = newTaskRow('u', 'CU-101', { title: 'x', status: 's1', project: 'P' }, 0);
  assert.deepEqual(Object.keys(r).sort(), ['created_at', 'description', 'due_date', 'estimate', 'id', 'parent_id',
    'priority', 'project', 'start_date', 'status', 'tags', 'title', 'updated_at', 'url', 'user_id'].sort());
  assert.equal(r.priority, 'normal');
  assert.deepEqual(r.tags, []);
});

test('activity and time rows', () => {
  const a = activityRow('u', 'CU-101', 'status', { from: 's1', to: 's2' }, 0);
  assert.deepEqual(Object.keys(a).sort(), ['at', 'data', 'id', 'task_id', 'type', 'user_id']);
  const t = timeEntryRow('u', 'CU-101', 0, 60000, '');
  assert.equal(t.manual, true);
  assert.throws(() => timeEntryRow('u', 'x', 5, 5));
});

test('durations', () => {
  assert.equal(parseDuration('1h30m'), 90 * 60000);
  assert.equal(parseDuration('45m'), 45 * 60000);
  assert.equal(parseDuration('1.5h'), 90 * 60000);
  assert.equal(parseDuration('20'), 20 * 60000);
  assert.throws(() => parseDuration('abc'));
  assert.equal(fmtDur(90 * 60000), '1h 30m');
});
