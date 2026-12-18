## Collection

Grafana Alloy runs as a DaemonSet and discovers Kubernetes pods through a read-only ClusterRole. It forwards only logs
from namespace `radio` to the in-cluster Loki Service and attaches pod, container, and app labels.

## Storage and access

Loki uses single-replica filesystem storage on a 10Gi PVC with a seven-day retention policy. Grafana uses a separate 2Gi
PVC and provisions Loki as its default datasource. The existing radio Ingress routes `/logs` to Grafana; Grafana's own
authentication remains enabled and the admin password comes from the existing manually managed Secret.

## Failure behavior

Logging is non-blocking for radio workloads. If Alloy, Loki, or Grafana is unavailable, radio playback and API traffic
continue unchanged. Missing logging Secret material must fail the Grafana pod visibly rather than silently enabling
anonymous access.
