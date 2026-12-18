## Purpose

Defines progress heartbeats and output-based health checks for the independent radio pipeline containers.

## Requirements

### Requirement: Bounded lightweight worker probes

Worker health commands MUST load only dependencies needed for the selected command. Worker exec probes SHALL allow 15
seconds for execution and SHALL defer steady-state liveness until startup has succeeded. Existing heartbeat freshness
limits and database-schema readiness checks MUST remain effective.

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

### Requirement: Worker progress health

Long-running Python workers SHALL publish a heartbeat after initialization and successful work cycles, and Kubernetes
SHALL be able to fail a probe when the heartbeat is older than its configured threshold. A worker intentionally sleeping
between scheduled work cycles MUST refresh its heartbeat during that sleep.

#### Scenario: Worker is progressing

- **WHEN** a worker completes its initialization or tick
- **THEN** its heartbeat is atomically updated with a current timestamp

#### Scenario: Worker is stuck

- **WHEN** a worker heartbeat exceeds the allowed age
- **THEN** the liveness probe fails so Kubernetes can restart the container

#### Scenario: Search waits between catalog ticks

- **WHEN** search is idle or in quota backoff before its next scheduled tick
- **THEN** it refreshes its heartbeat periodically
- **AND** Kubernetes does not restart the healthy worker

### Requirement: Pipeline output health

Liquidsoap and FFmpeg liveness SHALL be inferred from fresh shared runtime/output files without making transient media
output gaps change the public pod readiness, while Nginx SHALL retain an HTTP probe.

#### Scenario: Audio pipeline is producing output

- **WHEN** nowplaying metadata and HLS output are fresh
- **THEN** their probes succeed

#### Scenario: Audio pipeline stops progressing

- **WHEN** nowplaying or HLS output becomes stale
- **THEN** the corresponding probe fails without changing database state
