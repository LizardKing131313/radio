## Context

On 5.45.94.101, prefetch and queue-player each restarted following exec probe timeouts. Their cgroup reports no OOM
kills or CPU throttling. Host load is high on three vCPUs. A Python no-op takes 0.185s, health 2.934s and db-check
2.501s. `manager.main` eagerly imports every worker before dispatch.

## Goals / Non-Goals

Remove unnecessary work from probes and allow startup/load headroom while retaining failure on stale heartbeat and
unavailable schema. Do not deploy unrelated local API/UI changes, change worker algorithms, increase heartbeat age
limits, or conceal real hangs.

## Decisions

Use local imports in the existing CLI dispatcher, preserving all command contracts. New health services, threads and
duplicated path/config parsing are unnecessary. Keep DB exec readiness semantics. Increase only the three Python-worker
exec timeouts to 15s, matching existing output probes. Add startup health probes with a 300s nominal allowance (10s
period, 30 failures), so steady-state liveness waits for initialization. Keep liveness period/failure threshold and
heartbeat freshness unchanged.

Tests must reject unrelated worker/database imports during real health CLI execution and exercise fresh, missing and
stale heartbeats. Production comparison must use the existing image plus only the changed CLI file, with unchanged
application dependencies and source. A versioned derived image and server-side manifest backup provide rollback.

## Risks / Trade-offs

- Timeout headroom can delay restart of an unresponsive probe -> keep heartbeat ages and failure count unchanged and
  test stale rejection.
- Cold startup can take longer than steady state -> separate startup budget rather than weakening progress checks.
- Updating the single tightly coupled pod briefly interrupts stream output -> perform one controlled rollout after tests
  and benchmark validation.
- Shared VPS load may still cause scheduling delays -> measure repeated probe runtimes and observe actual kubelet
  events/restart counts after rollout.

## Storage recovery discovered during rollout

Image import temporarily crossed the existing 5% hard free-space threshold. Kubelet evicted application pods and kept
reclaiming even after image GC recovered roughly 4 GiB: `evictionMinimumReclaim=10%` required about 6 GiB total free (5%
threshold plus 10% reclaim). Preserve the hard threshold and set only minimum reclaim to 1 GiB in a supported kubelet
config drop-in. Back up the original effective config, restart k3s, and let the node clear DiskPressure normally; do not
remove the taint manually. Keep the same drop-in in Ansible for repeat provisioning. Validate all affected workloads and
TLS after recovery.
