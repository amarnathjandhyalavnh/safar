# Future Cloud Synchronization Design (Safar)

Safar currently operates **local-first** using browser `localStorage` (`safar.workspace.v1`, schema version `2`) so it works instantly offline and on static hosts like GitHub Pages. No authentication or database is required today.

If you later want multi-device cloud sync, introduce it cleanly without breaking existing users:

1. **Repository adapter interface**
   - Extract storage calls behind a small `WorkspaceRepository` contract (`load()`, `save(snapshot)`, `subscribe(cb)`).
   - Keep `LocalStorageRepository` as the default offline adapter; add a `CloudRepository` (e.g., Firestore or PostgreSQL via Express) only after authentication is chosen.

2. **Per-entity timestamps & tombstones**
   - `Page` already tracks `updatedAt` and `Block` tracks `createdAt`.
   - Add `updatedAt: number` and optional `deletedAt?: number | null` tombstones to `Block` and `Page` so offline edits and deletions merge reliably across devices instead of resurrecting deleted tasks.

3. **Conflict resolution**
   - Start with last-write-wins (LWW) per block/page using `updatedAt` for a single user across devices.
   - Keep `dailyHistory` merged per date key (`Math.max` for planned/completed or server recomputation from synced daily pages).

4. **One-time migration**
   - On first sign-in, prompt to import the existing `safar.workspace.v1` snapshot into the cloud account while preserving a local JSON/backup copy before clearing or replacing local state.

5. **Media / custom photo covers**
   - Today custom covers are compressed client-side data URLs capped for `localStorage`.
   - With cloud sync, upload cover images to object storage (e.g., Firebase Storage / S3) and store only the HTTPS URL on `Page.coverImage`.
