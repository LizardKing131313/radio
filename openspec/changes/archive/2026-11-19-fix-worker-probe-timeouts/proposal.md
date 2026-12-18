## Why

Healthy prefetch and queue-player workers were restarted when 5-second exec probes timed out on the shared VPS. The health CLI eagerly imports unrelated workers, making a heartbeat check take about three seconds before load spikes.

## What Changes

- Import command-specific dependencies only when dispatching that command.
- Give worker exec probes a 15-second execution budget and a startup probe, retaining heartbeat age limits and restart thresholds.
- Persist a bounded 1 GiB kubelet disk-recovery reserve after image import exposed a 10% reclaim target that kept all application pods evicted despite 4 GiB free. Retain the existing hard eviction thresholds.
- Verify fresh, missing and stale heartbeat behavior without importing database/download workers, then deploy only the scoped CLI change on top of the existing production image.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `worker-liveness`: health checks avoid unrelated imports and tolerate normal startup under host load without hiding stale workers.
- `deployment`: kubelet can recover from transient image-import disk pressure without requiring an excessive percentage of the whole shared disk.

## Impact

`manager/main.py`, focused CLI regression tests, `deploy/k8s/app.yaml`, Ansible image import and a kubelet storage-recovery drop-in. Validate with focused tests, full `make ci`, Ansible syntax checks, manifest rendering, production timing comparisons and an observation window covering multiple heartbeat/failure cycles. Preserve unrelated workspace edits, runtime data and rollback images.
