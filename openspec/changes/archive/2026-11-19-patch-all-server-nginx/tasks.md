## 1. Baseline

- [x] 1.1 Inventory running NGINX instances, image versions and public host responses.
- [x] 1.2 Verify fixed upstream versions and official controller/radio image availability.
- [x] 1.3 Export rollback resources and validate replacement manifests before cutover.

## 2. Implementation

- [x] 2.1 Reuse existing deployment and Ansible paths with pinned images, class and annotations.
- [x] 2.2 Stage and validate maintained ingress, switch traffic, migrate ACME issuers and stop old controller.
- [x] 2.3 Update radio NGINX workload image and independently validate its config.

## 3. Verification

- [x] 3.1 Verify running binaries, TLS, routes, image digests and absence of unpatched NGINX workers.
- [x] 3.2 Run OpenSpec validation, make ci, manifest rendering and diff checks; record any pre-existing failures.
- [x] 3.3 Document evidence and rollback, sync deployment specification and archive the change.
