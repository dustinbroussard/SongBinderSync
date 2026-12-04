import assert from 'node:assert/strict';
import { deduplicateLibraryByTitle, normalizeRecordTitle, planTitleDeduplication } from '../src/lib/titleDeduplication';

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

function makeTable<T extends { id?: string; key?: string }>(seed: T[] = []) {
  const rows = new Map<string, T>();
  const keyOf = (row: T) => String(row.id ?? row.key);
  for (const row of seed) rows.set(keyOf(row), row);
  return {
    async toArray() { return Array.from(rows.values()); },
    async bulkDelete(ids: string[]) { ids.forEach((id) => rows.delete(id)); },
    async bulkPut(items: T[]) { items.forEach((item) => rows.set(keyOf(item), item)); },
    async put(item: T) { rows.set(keyOf(item), item); },
    async get(id: string) { return rows.get(id); },
    values() { return Array.from(rows.values()); },
  };
}

const fakeDb: any = {
  songs: makeTable([
    { id: 'old-song', title: 'Same Song', lyrics: 'old', createdAt: 100, updatedAt: 100, metadata: {}, remoteId: 'remote-old', baseVersion: 4 },
    { id: 'new-song', title: ' same   song ', lyrics: 'new', createdAt: 200, updatedAt: 200, metadata: {} },
  ]),
  setlists: makeTable([
    { id: 'gig-a', name: 'Friday Gig', songIds: ['old-song'], createdAt: 100, updatedAt: 100, remoteId: 'remote-gig-a', baseVersion: 2 },
    { id: 'gig-b', name: 'friday gig', songIds: ['new-song'], createdAt: 200, updatedAt: 200 },
    { id: 'gig-c', name: 'Sunday Matinee', songIds: ['old-song'], createdAt: 300, updatedAt: 300 },
  ]),
  tombstones: makeTable([]),
  syncOutbox: makeTable([]),
  async transaction(_mode: string, _tables: unknown[], work: () => Promise<unknown>) { return work(); },
};
const deduped = await deduplicateLibraryByTitle(fakeDb);
assert.equal(deduped.removedSongs, 1);
assert.equal(deduped.removedSetlists, 1);
assert.equal(fakeDb.songs.values().length, 1);
assert.equal(fakeDb.songs.values()[0].id, 'new-song');
assert.equal(fakeDb.setlists.values().length, 2);
assert.equal(fakeDb.setlists.values().find((item: any) => item.id === 'gig-b').id, 'gig-b');
assert.deepEqual(fakeDb.setlists.values().find((item: any) => item.id === 'gig-c').songIds, ['new-song']);
assert.equal(fakeDb.tombstones.values()[0].id, 'old-song');
assert.equal(fakeDb.tombstones.values()[0].baselineStatus, 'ready');
assert.equal(fakeDb.tombstones.values()[1].id, 'gig-a');
assert.ok(fakeDb.syncOutbox.values().some((item: any) => item.key === 'song:old-song' && item.op === 'delete'));

process.stdout.write('Title deduplication invariants passed.\\n');
