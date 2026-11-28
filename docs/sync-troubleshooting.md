# Sync reliability notes

## Guarantees

- Sync operations are single-flight in the current tab and serialized with the Web Locks API across tabs when available.
- A sync trigger received during an active run is remembered. The engine schedules a follow-up pass after the current run releases its lock, so edits created after the current outbox snapshot are not stranded.
- Setlist relationship writes preserve first-seen song order while removing blank and repeated IDs before calling the version-guarded RPC.

## Duplicate handling

Songs and setlists use stable local IDs as their `legacy_id` values in Supabase. The database enforces per-user uniqueness for both. Setlist-song links are separately unique by setlist/song pair and setlist/position. The client now respects those invariants before writing; it does not delete records based on matching titles or similar content.

## Diagnosing a stalled sync

1. Check that the signed-in account matches the local database owner.
2. Check the sync status and pending outbox count in the app.
3. Check Supabase logs for PostgREST timeouts and RLS errors.
4. Use the app's sync diagnostics before manually changing cloud rows.
5. Do not run the superseded `supabase_phase1_migration.sql`; the current app depends on the version-guarded Phase 2 RPC.
