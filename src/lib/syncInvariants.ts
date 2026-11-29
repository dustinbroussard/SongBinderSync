/**
 * Returns every setlist song ID that has not been confirmed as an active cloud song.
 *
 * A setlist relationship write must be all-or-nothing: silently filtering an unresolved
 * ID would replace a complete setlist with a partial one in the cloud.
 */
export function findUnresolvedSetlistSongIds(
  songIds: readonly string[],
  songRemoteIdByLegacy: ReadonlyMap<string, string>
): string[] {
  return songIds.filter((songId) => !songRemoteIdByLegacy.has(songId));
}
