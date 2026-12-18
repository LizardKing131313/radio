## ADDED Requirements

### Requirement: Bounded lightweight worker probes

Worker health commands MUST load only dependencies needed for the selected command. Worker exec probes SHALL allow 15 seconds for execution and SHALL defer steady-state liveness until startup has succeeded. Existing heartbeat freshness limits and database-schema readiness checks MUST remain effective.

#### Scenario: Healthy worker on a busy host

- **WHEN** Kubernetes checks a fresh worker heartbeat under normal host contention
- **THEN** the CLI does not import unrelated workers, downloaders or database clients
- **AND** readiness and liveness allow a 15-second execution budget

#### Scenario: Worker starts slowly

- **WHEN** a worker is initializing before its first fresh heartbeat
- **THEN** its startup probe allows up to 30 failed checks spaced 10 seconds apart
- **AND** steady-state liveness is gated by startup success

#### Scenario: Worker heartbeat becomes stale

- **WHEN** its heartbeat is missing or exceeds the existing age threshold
- **THEN** the health command returns failure
- **AND** Kubernetes can still restart the worker after the existing liveness failure threshold
