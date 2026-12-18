## MODIFIED Requirements

### Requirement: Kubernetes production root

The project SHALL deploy the production workload and local logging stack through `kubectl apply -k deploy`.

#### Scenario: Logging resources are rendered

- **WHEN** an operator runs `kubectl kustomize deploy`
- **THEN** the output contains Loki, Grafana, Alloy, their Services/PVCs, RBAC, and `/logs` ingress routing

#### Scenario: Grafana credentials are not committed

- **WHEN** logging manifests are committed
- **THEN** only a secret example is committed
- **AND** the real Grafana password remains in the ignored manually managed Secret
