## Context

The 40 GiB shared server is 92% full. Running/rollback images, databases, uploads and PVCs must remain. Journals use 3.9 GiB; four private, unused build records from November 7 account for roughly 1.2 GiB. Existing audio is about 154 MiB, but a 5 GiB cold quota cannot fit safely. Existing quota cleanup preserves active catalog audio, so cleanup alone cannot bound growth.

## Goals / Non-Goals

Reclaim disposable diagnostics/build cache and prevent radio downloads from exhausting disk without deleting existing working audio. Preserve protected files, backups, rollback images, neighboring workloads and hard kubelet thresholds. Do not implement global pruning or alter database schemas.

## Decisions

Save before inventories and an explicit plan. Use native journal rotation/vacuum with a persistent 512 MiB/14-day limit and 6 GiB keep-free target. Revalidate exact build-cache IDs, descriptions, reclaimability and private status immediately before selective removal. Do not remove images, containers, volumes or transfer archives.

Use the existing prefetch worker and config. Set the admission quota to 1 GiB across cold, hot and staging files, free-space floor to 4 GiB, and maximum source/final audio download to 128 MiB. Reserve twice that size (source plus conversion output) synchronously before each asynchronous download; count other reservations to avoid concurrent oversubscription. Release reservations in finally, including cancellation. Cached hits bypass admission. Capacity deferral does not increment failures or blacklist IDs. Enforce yt-dlp max-filesize and final output size; delete only oversized newly created staging output. Existing protection/retention behavior stays intact.

The reserve cannot control unrelated projects writing to the same filesystem; it bounds radio admission and stops new downloads before the kubelet hard threshold. Ansible persists journal policy and guards image import with a disk-space preflight. Production image copies only config and prefetch module onto the existing probe-fixed release.

## Risks / Trade-offs

- A full protected cache stops catalog growth -> keep playback/cache hits alive and resume automatically when capacity returns.
- File accounting races -> fail closed on stat errors; use a single event-loop reservation counter with no await during admission.
- Journal vacuum removes historical diagnostics -> retain recent bounded logs and save pre-cleanup inventory/policy.
- Shared disk can be consumed by neighbors -> preserve headroom, bounded journals and a pre-import guard; do not claim absolute immunity from unrelated disk writes.
