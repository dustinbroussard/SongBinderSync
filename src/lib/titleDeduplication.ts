import type { Setlist, Song } from '../types';
import type { SyncOutboxItem, Tombstone } from './db';

type DedupeRecord = {
  id: string;
  createdAt: number;
  remoteId?: string;
  baseVersion?: number;
};

export type TitleDedupePlan<T extends DedupeRecord> = {
  winners: T[];
  losers: T[];
  unresolvedGroups: string[][];
};

export function normalizeRecordTitle(value: unknown): string {
  return String(value ?? '')
    .replace(/\s+\((?:Conflict|Restored) Copy\)$/i, '')
    .trim()
    .replace(/\s+/g, ' ')
    .toLocaleLowerCase();
}

function creationTime(value: unknown): number {
  const time = Number(value);
  return Number.isFinite(time) && time > 0 ? time : 0;
}

export function planTitleDeduplication<T extends DedupeRecord>(
  records: T[],
  titleOf: (record: T) => unknown
): TitleDedupePlan<T> {
  const groups = new Map<string, T[]>();
  for (const record of records) {
    const title = normalizeRecordTitle(titleOf(record));
    if (!title) continue;
    const group = groups.get(title) ?? [];
    group.push(record);
    groups.set(title, group);
  }

  const winners: T[] = [];
  const losers: T[] = [];
  const unresolvedGroups: string[][] = [];

  for (const group of groups.values()) {
    if (group.length < 2) continue;
    const ordered = [...group].sort((a, b) =>
      creationTime(b.createdAt) - creationTime(a.createdAt) || a.id.localeCompare(b.id)
    );
    const winner = ordered[0];
    const losing = ordered.slice(1);
    if (losing.some((record) => record.remoteId && !(Number(record.baseVersion) > 0))) {
      unresolvedGroups.push(group.map((record) => record.id));
      continue;
    }
    winners.push(winner);
    losers.push(...losing);
  }

  return { winners, losers, unresolvedGroups };
}

export type TitleDedupeResult = {
  removedSongs: number;
  removedSetlists: number;
  unresolvedGroups: number;
};

/**
 * Enforces the library's title identity rule after a complete cloud pull.
 * Cloud-backed losers become normal version-guarded tombstones, so Phase B
 * deletes them safely; local-only losers are removed locally.
 */
export async function deduplicateLibraryByTitle(db: any): Promise<TitleDedupeResult> {
  return db.transaction(
    'rw',
    [db.songs, db.setlists, db.tombstones, db.syncOutbox],
    async () => {
      const [songs, setlists] = await Promise.all([db.songs.toArray(), db.setlists.toArray()]);
      const songPlan = planTitleDeduplication<Song>(songs, (song) => song.title);
      const setlistPlan = planTitleDeduplication<Setlist>(setlists, (setlist) => setlist.name);
      const now = Date.now();
      const losingSongIds = new Set(songPlan.losers.map((song) => song.id));
      const songWinnerByLoserId = new Map<string, string>();
      const songWinnerByTitle = new Map<string, string>();

      for (const winner of songPlan.winners) {
        songWinnerByTitle.set(normalizeRecordTitle(winner.title), winner.id);
      }
      for (const loser of songPlan.losers) {
        const winnerId = songWinnerByTitle.get(normalizeRecordTitle(loser.title));
        if (winnerId) songWinnerByLoserId.set(loser.id, winnerId);
      }

      const tombstones: Tombstone[] = [];
      const outbox: SyncOutboxItem[] = [];
      const removeSongIds: string[] = [];
      const removeSetlistIds: string[] = [];

      const queueDelete = (
        type: 'song' | 'setlist',
        record: Song | Setlist
      ) => {
        if (!record.remoteId) return;
        const baseVersion = Number(record.baseVersion);
        const tombstone: Tombstone = {
          id: record.id,
          type,
          deletedAt: now,
          remoteId: record.remoteId,
          baseVersion,
          serverUpdatedAt: record.serverUpdatedAt,
          titleSnapshot: type === 'song' ? (record as Song).title : (record as Setlist).name,
          baselineStatus: 'ready',
        };
        tombstones.push(tombstone);
        outbox.push({
          key: `${type}:${record.id}`,
          entityType: type,
          entityId: record.id,
          op: 'delete',
          queuedAt: now,
          attempts: 0,
          remoteId: record.remoteId,
          baseVersion,
          status: 'pending',
        });
      };

      for (const loser of songPlan.losers) {
        queueDelete('song', loser);
        removeSongIds.push(loser.id);
      }
      for (const loser of setlistPlan.losers) {
        queueDelete('setlist', loser);
        removeSetlistIds.push(loser.id);
      }

      const losingSetlistIds = new Set(removeSetlistIds);
      const setlistsToUpdate: Setlist[] = [];
      for (const setlist of setlists) {
        if (losingSetlistIds.has(setlist.id)) continue;
        let changed = false;
        const songIds = setlist.songIds.map((id) => {
          const replacement = songWinnerByLoserId.get(id);
          if (!replacement) return id;
          changed = true;
          return replacement;
        });
        if (!changed) continue;
        const normalizedSongIds = Array.from(new Set(songIds));
        setlistsToUpdate.push({
          ...setlist,
          songIds: normalizedSongIds,
          updatedAt: now,
          dirty: 1,
        });
        outbox.push({
          key: `setlist:${setlist.id}`,
          entityType: 'setlist',
          entityId: setlist.id,
          op: 'upsert',
          queuedAt: now,
          attempts: 0,
        });
      }

      if (removeSongIds.length) await db.songs.bulkDelete(removeSongIds);
      if (removeSetlistIds.length) await db.setlists.bulkDelete(removeSetlistIds);
      if (setlistsToUpdate.length) await db.setlists.bulkPut(setlistsToUpdate);
      if (tombstones.length) await db.tombstones.bulkPut(tombstones);
      if (outbox.length) await db.syncOutbox.bulkPut(outbox);

      return {
        removedSongs: removeSongIds.length,
        removedSetlists: removeSetlistIds.length,
        unresolvedGroups: songPlan.unresolvedGroups.length + setlistPlan.unresolvedGroups.length,
      };
    }
  );
}
