## 1. Plan and cleanup

- [x] 1.1 Inventory disk, journals, private build-cache records, live services and protected data.
- [x] 1.2 Save the exact cleanup plan, data/image/volume inventories and rollback configuration.
- [x] 1.3 Apply journal retention and identity-checked selective build-cache cleanup, then verify data/services.

## 2. Admission control

- [x] 2.1 Add failing tests for low space, full protected quota, cache hits, concurrent reservations and release.
- [x] 2.2 Extend existing prefetch/config with bounded admission and maximum download size; persist
  settings/provisioning.
- [x] 2.3 Run focused tests, full make ci, Ansible syntax and manifest checks.

## 3. Deployment and proof

- [x] 3.1 Compare scoped production files and build/import only the intended patch with adequate headroom.
- [x] 3.2 Roll out, verify effective limits and safe pause/resume, and observe readiness/API/HLS and free space.
- [x] 3.3 Record exact reclaimed space and preserved data, sync specs and archive the change.
