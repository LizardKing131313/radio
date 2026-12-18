## 1. Kubernetes logging stack

- [x] 1.1 Add Loki filesystem storage with seven-day retention.
- [x] 1.2 Add Grafana with provisioned Loki datasource and protected ingress path.
- [x] 1.3 Add Alloy DaemonSet and read-only Kubernetes RBAC for `radio` pod logs.
- [x] 1.4 Add Secret example for the Grafana password without committing real credentials.

## 2. Admin and documentation

- [x] 2.1 Add admin link to `/logs/`.
- [x] 2.2 Document local log access, secret setup, and retention.
- [x] 2.3 Update OpenSpec main capabilities and `docs/next-plan.md`.

## 3. Validation

- [x] 3.1 Render strict kustomize manifests and validate OpenSpec.
- [ ] 3.2 Deploy and accept log collection, authentication, and retention in production.
