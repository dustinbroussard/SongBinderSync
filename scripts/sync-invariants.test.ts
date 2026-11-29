import assert from 'node:assert/strict';
import { findUnresolvedSetlistSongIds } from '../src/lib/syncInvariants';

function uniqueOrderedIds(values: unknown[]): string[] {
  return Array.from(new Set(values.map((value) => String(value || '').trim()).filter(Boolean)));
}

assert.deepEqual(
  uniqueOrderedIds(['song-a', 'song-b', 'song-a', '', null, undefined, ' song-c ', 'song-b']),
  ['song-a', 'song-b', 'song-c']
);
assert.deepEqual(uniqueOrderedIds([]), []);
assert.deepEqual(uniqueOrderedIds(['', null, undefined]), []);

// A setlist is safe to write only when every referenced song has a confirmed
// active cloud ID. Empty setlists remain valid when they are intentionally empty.
const confirmedSongs = new Map([
  ['song-a', 'cloud-a'],
  ['song-b', 'cloud-b'],
]);
assert.deepEqual(findUnresolvedSetlistSongIds(['song-a', 'song-b'], confirmedSongs), []);
assert.deepEqual(findUnresolvedSetlistSongIds([], confirmedSongs), []);
assert.deepEqual(
  findUnresolvedSetlistSongIds(['song-a', 'missing-song', 'song-b'], confirmedSongs),
  ['missing-song']
);
assert.deepEqual(
  findUnresolvedSetlistSongIds(['dangling-id'], confirmedSongs),
  ['dangling-id']
);
assert.deepEqual(
  findUnresolvedSetlistSongIds(['song-a', 'song-a'], confirmedSongs),
  []
);

process.stdout.write('Sync invariants passed.\n');
