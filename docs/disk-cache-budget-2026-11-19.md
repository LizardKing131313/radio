# Server cleanup and radio cache budget — 2026-11-19

Server: `root@5.45.94.101`. The user authorized freeing space without deleting databases or working data and preventing radio-cache growth from causing DiskPressure.

## Cleanup and preservation

A durable dry-run plan and before inventories were saved in `/root/radio-disk-cache-20261119/plan.json`. Before cleanup, available space was 3,295,862,784 bytes (3.07 GiB). System journals occupied about 3.9 GiB. Five exact unused private BuildKit records from 2026-11-07 were selected by ID, description, creation time and reclaimable/private state. Shared records, all images, containers, volumes, uploads, transfer archives, working source, databases, audio and backups were excluded.

Native journal rotation/vacuum reduced persistent journals to about 453 MiB. `/etc/systemd/journald.conf.d/90-radio-disk-budget.conf` now sets `SystemMaxUse=512M`, `SystemKeepFree=6G`, `RuntimeMaxUse=64M`, `MaxRetentionSec=14day`, `SystemMaxFileSize=64M`; the same file is provisioned by Ansible. The age setting is a maximum age, not a promise to retain fourteen days when the size cap is reached.

Selective build-cache removal used the planned IDs only, rechecking identity/state before each call. Buildx's initial combined boolean filter did not reclaim these records; targeting the revalidated IDs with zero reserved cache space did. Only rebuildable records were removed; original image and volume inventories remained identical. Private build cache fell from approximately 1.234 GB to a few KiB, while approximately 502 MB of shared image-backed cache remained protected.

After cleanup, free space was 8,651,538,432 bytes (8.06 GiB): approximately **4.99 GiB reclaimed**. The production image import temporarily used part of this headroom and then returned to roughly 8.1 GiB free. No global image/system/volume prune was run.

Preservation checks passed after rollout: all **51 original audio files** retained identical SHA256 hashes by basename; both PVC UIDs and backing volumes were unchanged; all ten original Docker image inventory entries remained present; Docker volume inventory was unchanged. A fresh radio PostgreSQL custom-format dump was saved, its archive listing read successfully and checksum verified. This is a backup-integrity check, not an isolated full restore test. All five existing hostnames passed TLS verification and their expected root statuses (radio/MetalPlus/RadarPlus 200, dev 301, admin-dev 302).

## Cache admission policy

The existing `cold_quota_bytes` setting is now 1 GiB and also bounds admission across cold, hot and staging files. Existing maintenance protections remain effective: protected catalog/queued/playing files are not deleted just to meet quota. Before a new download starts, the worker checks both actual cache usage and real filesystem availability.

- Audio admission quota: `1073741824` bytes (1 GiB).
- Minimum free space after accounting for reservations: `4294967296` bytes (4 GiB).
- Maximum individual source/final audio file: `134217728` bytes (128 MiB).
- Each concurrent download reserves twice that size (256 MiB) for source plus conversion output before yielding to another task. Existing staging usage is counted conservatively as well.

When admission would exceed either budget, the worker defers new downloads without incrementing fail counts or blacklisting tracks. Existing cache hits and playback continue. New downloads resume automatically when capacity returns. Reservations are released on success, error or cancellation. yt-dlp receives `--max-filesize`; an oversized newly created staging output is rejected before catalog promotion. No existing audio is removed by this admission path.

The guard controls radio's own admission; unrelated processes can still consume the shared disk. The 4 GiB floor is substantially above the existing kubelet 5% hard threshold on this filesystem. The hard eviction thresholds and the preceding 1 GiB minimum-reclaim fix were retained.

## Deployment and validation

The scoped image is `radio-manager:disk-cache-20261119`, image ID `sha256:687f8a3c10a23b9cc615ca92f8e554d914920c4d282765cf3ea7862b8a90ed0d`. It copies only `manager/config.py` and `manager/prefetch/prefetch.py` onto the preceding probe-fixed production image. Production baseline modules were compared against the repository baseline before copying, so unrelated local UI/API edits were not deployed. The prior image remains available for rollback; the containerd `latest` alias points to the new pinned release for existing jobs.

The public YAML, server ConfigMap and `/opt/radio/app` source retain the same settings. Ansible also persists journal limits and checks `free >= 4 GiB + 2 * image size` before streaming image import. Import remains pinned against kubelet image GC and does not create an extra host tar archive.

Regression tests cover low free space and resumption, protected full-cache behavior and cache hits, concurrent reservations, release on error/cancellation, stat failures, maximum downloader arguments and rejection of oversized staging output. Full CI passed: **143 Python tests, 1 skipped**, **19 frontend tests**, lint/typecheck/build and strict OpenSpec checks. Ansible syntax and Kubernetes rendering passed.

A separate read-only process in the new production container verified the effective limits, positive admission, simulated low-space rejection, quota rejection and restored admission, without filling the disk or changing the running worker's settings. Preservation evidence is in `preservation-proof.json`. A ten-minute readiness/API/HLS/free-space/node-pressure observation is saved to `observation.json`; the completed result is recorded after observation finishes.

The observation completed successfully: **21 samples over 601 seconds**, all **7/7 Ready**, zero container restarts, zero new probe errors, DiskPressure false at every check, and 42 successful HTTPS API/HLS checks. Free space stayed around **8.1 GiB**. A final repeat preservation check again confirmed all 51 original audio hashes, both PVC identities, all original image entries and all Docker volumes. The rendered Ansible import guard was also exercised with stub commands: insufficient headroom exited before any export/import call; sufficient headroom permitted the pipeline.

## Recovery and repeatability

Server evidence and recovery assets are under `/root/radio-disk-cache-20261119/`: plan, cleanup results, original public ConfigMap/Deployment, source backups, data/image/volume inventories, PostgreSQL dump/checksum and live verification. Historical journals/build cache removed by the authorized cleanup are not rollback assets and cannot be restored from these inventories.

For application rollback, use `rollback-deployment-patch.json` to return radio-manager containers/init containers to `radio-manager:probe-fix-20261119`, and `rollback-configmap-patch.json` if old public settings are also required. Rollback patches avoid stale resourceVersion conflicts. Restoring the former 5 GiB cache quota removes this safety improvement; keep the new limits unless troubleshooting specifically requires reversal. The journal policy can be changed by editing/removing its dedicated drop-in and restarting journald; already vacuumed historical logs are not recovered by changing that policy.

References: [Buildx selective prune](https://docs.docker.com/reference/cli/docker/buildx/prune/), [journald retention and free-space settings](https://www.freedesktop.org/software/systemd/man/latest/journald.conf.html), [yt-dlp max-filesize](https://github.com/yt-dlp/yt-dlp#video-selection).
