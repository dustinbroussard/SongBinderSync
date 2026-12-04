import assert from 'node:assert/strict';
import { normalizeRecordTitle, planTitleDeduplication } from '../src/lib/titleDeduplication';

const songs = [
  { id: 'older', title: '  The Rest Is Still You ', createdAt: 100, remoteId: 'r1', baseVersion: 2 },
  { id: 'newer', title: 'the rest is still you', createdAt: 200 },
  { id: 'unrelated', title: 'Another Song', createdAt: 50 },
];
const plan = planTitleDeduplication(songs, (song) => song.title);
assert.deepEqual(plan.losers.map((song) => song.id), ['older']);
assert.deepEqual(plan.winners.map((song) => song.id), ['newer']);
assert.equal(normalizeRecordTitle('A Setlist (Conflict Copy)'), 'a setlist');
assert.equal(normalizeRecordTitle('A Setlist (Restored Copy)'), 'a setlist');

const ties = planTitleDeduplication([
  { id: 'b', title: 'Same', createdAt: 100 },
  { id: 'a', title: ' same ', createdAt: 100 },
], (record) => record.title);
assert.equal(ties.winners[0].id, 'a', 'equal creation times use a stable ID tie-break');

const unsafe = planTitleDeduplication([
  { id: 'local-new', title: 'Same', createdAt: 200 },
  { id: 'remote-old', title: 'Same', createdAt: 100, remoteId: 'remote-id' },
], (record) => record.title);
assert.equal(unsafe.losers.length, 0, 'do not delete cloud records without a version baseline');
assert.equal(unsafe.unresolvedGroups.length, 1);

process.stdout.write('Title deduplication invariants passed.\\n');
