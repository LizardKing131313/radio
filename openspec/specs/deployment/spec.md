## Purpose

Defines the production deployment shape. The target runtime is Kubernetes with a single kustomize root, explicit
workloads, and optional Ansible provisioning for a single VPS.
## Requirements
### Requirement: Bounded diagnostics and safe import headroom

VPS provisioning SHALL cap persistent journals at 512 MiB with a 14-day maximum age and 6 GiB keep-free target. Cleanup MUST use a saved plan and preserve databases, PVCs, uploads, working audio, current/rollback images and ambiguous resources. Image import MUST fail before mutation when its disk headroom preflight fails.

#### Scenario: Historical diagnostics occupy disk

- **WHEN** cleanup is authorized
- **THEN** only archived journals and identity-checked unused private build cache from the explicit plan are removed
- **AND** application data, image inventory and volume identity remain unchanged

#### Scenario: Image import has insufficient capacity

- **WHEN** free disk cannot accommodate the image transfer/unpack reserve above the operating floor
- **THEN** deployment stops before import instead of triggering kubelet disk eviction

### Requirement: Bounded disk pressure recovery

VPS provisioning SHALL bound kubelet minimum disk reclaim to 1 GiB while preserving the configured hard eviction thresholds. Recovery from transient image-import pressure MUST be verified through node conditions and workload readiness without deleting application data or bypassing the pressure taint.

Application image import MUST stream directly into containerd and pin the imported local image against kubelet image GC, so an image without a public registry source remains available for rollout.

#### Scenario: Temporary image import fills disk

- **WHEN** image import crosses a hard disk threshold and image garbage collection restores sufficient free space
- **THEN** kubelet can recover after the hard threshold plus the bounded reclaim reserve is available
- **AND** the pressure taint clears through normal node health reporting
- **AND** PostgreSQL, ingress and radio workloads are checked after recovery

### Requirement: Patched NGINX deployment

The deployment MUST pin radio and ingress NGINX images containing the 2026-11-18 security fixes or later fixes. Provisioning SHALL use a maintained ingress controller and preserve HTTP routing, TLS, HTTP-01 renewal and HLS streaming settings during migration.

#### Scenario: Security update is deployed

- **WHEN** NGINX is updated on an existing server
- **THEN** each running NGINX process and active workload image is verified against a fixed upstream version or vendor security package
- **AND** all existing public hostnames retain their baseline routing and certificate behavior
- **AND** an application outage that predates the update is reported separately from proxy health

#### Scenario: Server is provisioned again

- **WHEN** Ansible installs the ingress controller
- **THEN** it applies the pinned maintained controller manifest and uses its class and annotations for radio and HTTP-01 issuance

### Requirement: Kubernetes production root

The project SHALL deploy the production workload through `kubectl apply -k deploy`. The rendered manifests MUST be
validated before rollout, and a successful rollout MUST be followed by API, web, and HLS smoke checks.

#### Scenario: Fresh production apply

- **WHEN** required secrets and images are available
- **THEN** `kubectl apply -k deploy` creates or updates the namespace, database, migration job, app pod, services,
  ingress, and backup job
- **AND** `kubectl kustomize deploy` succeeds before apply

#### Scenario: Local logging stack is rendered

- **WHEN** an operator runs `kubectl kustomize deploy`
- **THEN** the output includes Loki, Grafana, Alloy, their storage and RBAC resources
- **AND** the radio Ingress routes `/logs` to Grafana

#### Scenario: Production rollout is ready

- **WHEN** the radio deployment reports all required containers ready
- **THEN** `/api/health`, `/player`, `/admin`, and the HLS master playlist return successful responses

### Requirement: Kubernetes owns process lifecycle

Long-running radio processes MUST be modeled as Kubernetes-managed containers or jobs, not as a Python supervisor inside
the application.

#### Scenario: Worker process exits

- **WHEN** search, prefetch, queue-player, API, Liquidsoap, FFmpeg, or Nginx exits unexpectedly
- **THEN** kubelet restarts the owning container according to the workload policy

#### Scenario: Python command wraps FFmpeg

- **WHEN** `python -m manager ffmpeg-hls` starts
- **THEN** Python assembles arguments and execs `ffmpeg`
- **AND** it does not supervise FFmpeg with a custom process manager

### Requirement: Kubernetes probes reflect component health

The deployment SHALL configure liveness/readiness probes for API, Python workers, Liquidsoap, FFmpeg, and Nginx using
process progress, database readiness, or fresh pipeline output as appropriate.

#### Scenario: Worker process is alive but stale

- **WHEN** a Python worker stops updating its heartbeat
- **THEN** its liveness probe fails and Kubernetes can restart that container

#### Scenario: API database is unavailable

- **WHEN** API HTTP is alive but database schema access fails
- **THEN** readiness fails while the liveness endpoint remains available

### Requirement: Optional VPS provisioning

The project SHALL keep single-VPS provisioning in Ansible without making Ansible the application runtime orchestrator.

#### Scenario: VPS bootstrap

- **WHEN** Ansible provisioning runs against the target host
- **THEN** it installs the required host packages, builds or deploys the image, and applies Kubernetes manifests

### Requirement: Reliable Ansible SSH transport

Production Ansible deployments SHALL use a non-multiplexed SSH transport that does not depend on a WSL control socket.
When Ansible runs from WSL on Windows, it SHALL be able to use the Windows OpenSSH executable with
`ControlMaster=no` and `ControlPath=none`.

#### Scenario: Deploy from WSL controller

- **WHEN** an operator runs an origin or edge deployment from WSL
- **THEN** Ansible connects through the configured working SSH executable
- **AND** the playbook does not fail because of a local WSL-vsock/control-socket error

### Requirement: Edge proxy DNS path

The public edge hostname SHALL resolve directly to the edge VPS without a Cloudflare proxy layer when serving the live
HLS stream. TLS SHALL terminate at the edge nginx using its managed Let's Encrypt certificate.

#### Scenario: Edge HLS request

- **WHEN** a client requests the edge hostname
- **THEN** DNS routes it directly to the edge VPS
- **AND** nginx proxies the request to the origin over IPv4 with the origin Host and TLS SNI

### Requirement: Web client assets in production deployment

The production deployment SHALL include the built web-client assets needed to serve the player and admin UI through the
existing `radio` HTTP service.

#### Scenario: Fresh production apply with web assets

- **WHEN** the production image and manifests are applied with `kubectl apply -k deploy`
- **THEN** the resulting HTTP service can serve the player shell, admin shell, manifest, service worker, and static
  assets
- **AND** no separate long-running Node or frontend server container is required

#### Scenario: API container starts

- **WHEN** the API container starts from the production image
- **THEN** the built web-client assets required by the configured web routes are present
- **AND** missing assets fail readiness or tests before production rollout rather than returning a broken shell

### Requirement: Nginx routing for web clients, API, and HLS

The production Nginx configuration SHALL keep direct HLS serving and API proxying distinct from web-client shell
routing.

#### Scenario: HLS request is received

- **WHEN** Nginx receives a request under `/hls/`
- **THEN** it serves the request from the HLS output volume as before
- **AND** web-client fallback routing does not intercept the request

#### Scenario: API request is received

- **WHEN** Nginx receives a request under `/api/`
- **THEN** it proxies the request to the FastAPI container as before
- **AND** web-client fallback routing does not intercept the request

#### Scenario: Web client request is received

- **WHEN** Nginx receives a request for a player, admin, manifest, service worker, or static asset route
- **THEN** it routes the request to the component that serves built web-client files
- **AND** the request does not require an additional Kubernetes Service

### Requirement: Scheduled retention workload

The Kubernetes deployment SHALL include a dedicated CronJob for retention that uses the production application image,
the PostgreSQL Secret, the radio config ConfigMap, and the existing cache PVC.

#### Scenario: Retention CronJob is rendered

- **WHEN** `kubectl kustomize deploy` renders the manifests
- **THEN** a retention CronJob is present with `concurrencyPolicy: Forbid`
- **AND** its command runs `python -m manager retention --delete`
- **AND** it mounts the cache PVC and can reach PostgreSQL
