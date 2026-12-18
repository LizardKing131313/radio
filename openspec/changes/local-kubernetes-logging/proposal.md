## Why

Production logs are currently only available through direct `kubectl logs` calls. The application container cannot safely
read Kubernetes stdout itself, so operators need a local web log viewer without sending logs to a hosted cloud service.

## What Changes

- Deploy self-hosted Grafana OSS, Loki OSS, and Grafana Alloy inside the existing k3s cluster.
- Collect logs from the `radio` namespace and retain them locally for seven days.
- Expose Grafana under the existing HTTPS host at `/logs/` with anonymous access disabled.
- Add an authenticated admin link to the log viewer.

## Capabilities

### New Capabilities

- `local-kubernetes-logging`: Self-hosted log collection, storage, and viewing.

### Modified Capabilities

- `deployment`: Add local logging workloads, PVCs, RBAC, and ingress routing.
- `web-client-surface`: Add a protected link from admin UI to Grafana.

## Impact

- Adds three Kubernetes workloads and two small PVCs on the existing VPS.
- Adds `GRAFANA_ADMIN_PASSWORD` to the manually managed Kubernetes Secret.
- No Grafana Cloud account, external SaaS dependency, or application log endpoint is introduced.
