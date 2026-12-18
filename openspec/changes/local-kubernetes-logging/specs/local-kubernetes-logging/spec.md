## ADDED Requirements

### Requirement: Local log collection

The deployment SHALL collect stdout/stderr logs from containers in namespace `radio` using self-hosted components only.

#### Scenario: Radio container log is searchable

- **WHEN** a radio container writes a log line to stdout or stderr
- **THEN** Alloy forwards it to the in-cluster Loki service
- **AND** Grafana can filter it by pod and container labels

#### Scenario: Logging backend is unavailable

- **WHEN** Alloy, Loki, or Grafana is unavailable
- **THEN** radio API, playback, and worker workloads continue without waiting for the logging stack

### Requirement: Protected local log viewer

Grafana SHALL be exposed through the existing HTTPS ingress with anonymous access disabled and local persistent storage.

#### Scenario: Operator opens logs

- **WHEN** an authenticated operator opens `/logs/`
- **THEN** Grafana presents the Loki log datasource
- **AND** unauthenticated users cannot view logs

#### Scenario: Log retention

- **WHEN** logs are older than seven days
- **THEN** Loki removes them according to its retention policy
