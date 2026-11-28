import assert from 'node:assert/strict';

function uniqueOrderedIds(values: unknown[]): string[] {
  return Array.from(new Set(values.map((value) => String(value || '').trim()).filter(Boolean)));
}

assert.deepEqual(
  uniqueOrderedIds(['song-a', 'song-b', 'song-a', '', null, undefined, ' song-c ', 'song-b']),
  ['song-a', 'song-b', 'song-c']
);
assert.deepEqual(uniqueOrderedIds([]), []);
assert.deepEqual(uniqueOrderedIds(['', null, undefined]), []);

process.stdout.write('Sync invariants passed.\n');
