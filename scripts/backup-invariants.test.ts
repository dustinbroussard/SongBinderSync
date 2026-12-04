import assert from 'node:assert/strict';
function parseBackup(data: any) {
  assert.ok(data && typeof data === 'object' && !Array.isArray(data));
  const songs = data.songs ?? data.data?.songs ?? data.library?.songs ?? [];
  const setlists = data.setlists ?? data.data?.setlists ?? data.library?.setlists ?? [];
  assert.ok(Array.isArray(songs) && Array.isArray(setlists));
  assert.ok(songs.length || setlists.length, 'empty backup must be rejected');
  return { songs: songs.map((song: any) => ({ ...song, id: String(song.id), lyrics: typeof song.lyrics === 'string' ? song.lyrics : '', metadata: song.metadata && typeof song.metadata === 'object' ? song.metadata : {} })),
    setlists: setlists.map((setlist: any) => ({ ...setlist, id: String(setlist.id), songIds: (setlist.songIds ?? setlist.song_ids ?? setlist.songs ?? []).filter((id: any) => typeof id === 'string') })) };
}
const result = parseBackup({ songs: [{ id: 's1', lyrics: 'full text', bpm: 92, metadata: { key: 'Am' } }], setlists: [{ id: 'l1', songs: ['s1'] }] });
assert.equal(result.songs[0].lyrics, 'full text'); assert.equal(result.songs[0].bpm, 92); assert.equal(result.songs[0].metadata.key, 'Am');
assert.deepEqual(result.setlists[0].songIds, ['s1']);
assert.equal(parseBackup({ data: { songs: [{ id: 's2' }], setlists: [] } }).songs[0].id, 's2');
assert.throws(() => parseBackup([])); assert.throws(() => parseBackup({ songs: [], setlists: [] }));
process.stdout.write('Backup format invariants passed.\\n');
