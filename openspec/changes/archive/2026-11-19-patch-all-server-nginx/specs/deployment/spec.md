## ADDED Requirements

### Requirement: Patched NGINX deployment

The deployment MUST pin radio and ingress NGINX images containing the 2026-11-18 security fixes or later fixes.
Provisioning SHALL use a maintained ingress controller and preserve HTTP routing, TLS, HTTP-01 renewal and HLS streaming
settings during migration.

#### Scenario: Security update is deployed

- **WHEN** NGINX is updated on an existing server
- **THEN** each running NGINX process and active workload image is verified against a fixed upstream version or vendor
  security package
- **AND** all existing public hostnames retain their baseline routing and certificate behavior
- **AND** an application outage that predates the update is reported separately from proxy health

#### Scenario: Server is provisioned again

- **WHEN** Ansible installs the ingress controller
- **THEN** it applies the pinned maintained controller manifest and uses its class and annotations for radio and HTTP-01
  issuance
