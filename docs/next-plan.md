# Next Plan

## Current State

The radio is deployed and running in production. The public runtime check confirms:

- `/api/health`, `/api/current`, `/player`, and `/admin` return HTTP 200.
- HLS is reachable through the edge.
- The HLS media sequence advanced from `1785107306` to `1785107310` over eight seconds.
- A new origin/edge rollout is not currently required.

## Completed

- Production runtime acceptance checks completed.
- `add-player-pwa-admin-frontend` archived.
- `stabilize-production-runtime` archived.
- `retention-data-lifecycle` implemented, deployed, accepted, and archived.
- YouTube Live metadata synchronization implemented, accepted with live polling disabled, and archived.
- Runtime monitoring implemented, production scrape accepted, and archived.
- Runtime dashboard and worker liveness deployed, accepted, and archived.
- Search heartbeat liveness hotfix deployed, accepted, and archived.

## Next OpenSpec Change

`admin-queue-drag-drop` is implemented locally and awaits the full validation/deployment acceptance pass.
`local-kubernetes-logging` is implemented locally and awaits manifest validation and deployment acceptance.

Implementation order:

1. Run full Python/frontend validation and strict OpenSpec validation.
2. Build and deploy the admin/API image.
3. Accept the four-column admin layout, catalog-to-queue drop, and pending queue reorder in production.
4. Archive the change after acceptance.
5. Add `GRAFANA_ADMIN_PASSWORD` to the VPS-only `deploy/k8s/secret.yaml`, deploy the local logging stack, and accept
   `/logs/`.

## Later Backlog

1. YouTube Live configured polling when a real live video flow exists.
2. Search indexing only after a measured performance problem.

Do not add Redis, a message broker, microservices, or custom orchestration without a concrete measured problem and a
separate OpenSpec change.
