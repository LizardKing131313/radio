## 1. Evidence and regression

- [x] 1.1 Confirm timeout restarts, no OOM, and measure production CLI cost.
- [x] 1.2 Add failing CLI tests proving import isolation and fresh/stale/missing outcomes.

## 2. Implementation

- [x] 2.1 Use command-local imports in the existing dispatcher.
- [x] 2.2 Adjust worker probe budgets and startup gating without changing freshness limits.
- [x] 2.3 Run focused tests, make ci and manifest validation.

## 3. Production

- [x] 3.1 Benchmark only the scoped CLI change against the production base image and retain rollback.
- [ ] 3.4 Recover transient DiskPressure with bounded reclaim and persist streamed, pinned image import.
- [x] 3.2 Deploy the scoped image and probes, then verify API/HLS and observe restarts/events under load.
- [x] 3.3 Document measured evidence, sync the liveness specification and archive the completed change.
- [x] 3.4 Recover the storage-pressure incident with a bounded reclaim reserve, pin local images, and verify all
  affected workloads and TLS.
