## ADDED Requirements

### Requirement: Bounded disk pressure recovery

VPS provisioning SHALL bound kubelet minimum disk reclaim to 1 GiB while preserving the configured hard eviction
thresholds. Recovery from transient image-import pressure MUST be verified through node conditions and workload
readiness without deleting application data or bypassing the pressure taint.

Application image import MUST stream directly into containerd and pin the imported local image against kubelet image GC,
so an image without a public registry source remains available for rollout.

#### Scenario: Temporary image import fills disk

- **WHEN** image import crosses a hard disk threshold and image garbage collection restores sufficient free space
- **THEN** kubelet can recover after the hard threshold plus the bounded reclaim reserve is available
- **AND** the pressure taint clears through normal node health reporting
- **AND** PostgreSQL, ingress and radio workloads are checked after recovery
