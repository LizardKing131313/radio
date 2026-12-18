## Why

The shared VPS has only about 3.1 GiB free while radio allows 5 GiB of cold cache. Protected audio can exceed that
quota, and a batch of concurrent downloads can allocate more before maintenance runs. System journals occupy about 4 GiB
and rebuildable private build cache about 1.2 GiB.

## What Changes

- Save a precise cleanup plan and preserve databases, volumes, media, uploads, source files and current/rollback images.
- Bound journal retention and remove only archived diagnostics and explicitly selected unused private build-cache
  records.
- Set a 1 GiB audio admission budget, 4 GiB minimum free-space reserve and bounded individual downloads. Reserve space
  before concurrent downloads; defer new downloads without blacklisting tracks or deleting existing audio.
- Persist runtime/provisioning configuration and validate safe pause/resume behavior and live radio after rollout.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `prefetch-cache`: admission control prevents protected audio or concurrent batches from overrunning cache/free-space
  budgets.
- `deployment`: bounded diagnostic journals and safe local image-import headroom preserve small-VPS disk capacity.

## Impact

Prefetch worker/config, regression tests, public YAML and Ansible journal settings. Deploy only scoped files on the
existing production image. Validate plan identities, fresh/stale quota/free-space cases, reservation release, existing
cache hits, full CI, retained service/PVC/image inventories and production readiness/API/HLS observation. No global
image/volume prune or business-data cleanup.
