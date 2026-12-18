# Radio worker probe fix on 5.45.94.101

## Cause and change

Prefetch and queue-player had each restarted after Kubernetes exec probe timeouts. Later timeout events also affected
search. The three workers had 5-second readiness/liveness budgets. The health command imported every worker and
downloader before checking a heartbeat. On the loaded three-vCPU host, a Python no-op took 0.185s, health 2.934s and
db-check 2.501s. Prefetch cgroup counters showed no OOM kills or CPU throttling.

`manager/main.py` now imports each command's dependencies only when selected. The three workers retain DB readiness and
heartbeat liveness, with 15-second execution budgets. Startup probes gate steady-state checks (10-second period, 30
failures). Heartbeat age limits remain search/prefetch 900 seconds and queue-player 120 seconds; liveness still uses a
30-second period and three failures. API, NGINX and media-process algorithms were not changed.

Production uses `radio-manager:probe-fix-20261119` (image ID
`sha256:dca4517bf69331c9ea34569091df2dddab3b795ad80ae1bc4b1d8d2541cec20d`). The derived image copies only
`manager/main.py` onto the original production image
`sha256:c7ac6552e24dcac61522dfc06d12c9282711fa2438809f56529cc1c433239664`; no unrelated local application/UI changes
were deployed. The containerd alias `radio-manager:latest` also points to the fixed image for existing CronJob/Alembic
definitions. Both local references are pinned against kubelet image GC. Docker retains the original
`radio-manager:latest` image for rollback.

## Measurements and validation

On the same VPS with each Docker benchmark limited to one CPU, five samples per command were:

| Command  | Original seconds                  | Fixed seconds                     |
|----------|-----------------------------------|-----------------------------------|
| health   | 2.389, 1.716, 1.678, 1.762, 1.829 | 1.319, 1.201, 1.040, 1.025, 1.173 |
| db-check | 2.169, 3.610, 2.845, 2.050, 2.065 | 1.546, 1.741, 1.740, 1.566, 1.877 |

The live fixed prefetch container subsequently measured health at 1.055–1.121s and DB readiness at 1.728–1.885s. It
reported zero OOM kills and zero CPU throttling. Stale heartbeat still returned exit code 1 in the benchmark. Tests
block unrelated imports and verify fresh/stale/missing heartbeat behavior for all three workers.

Validation passed: focused tests; full `make SHELL=C:/msys64/usr/bin/bash.exe ci` (136 Python tests passed, one skipped;
19 frontend tests passed; lint/typecheck/build); rendered Kubernetes manifests; WSL Ansible `--syntax-check`; diff
whitespace checks.

The new pod is observed every 30 seconds for ten minutes, checking all seven container readiness/restart counters, new
kubelet probe events, and real HTTPS API/HLS responses. Evidence is written to
`/root/radio-probe-fix-20261119/observation.json`.

The completed observation passed: 21 samples over 600 seconds, all 7/7 Ready, zero restarts in every container, zero new
probe failures, and 42 successful HTTPS API/HLS checks. This verifies the observed window; it does not establish
indefinite stability or remove the separate disk-capacity limitation below. Full CI passed with 136 Python tests (1
skipped), 19 frontend tests, lint/typecheck/build and strict OpenSpec validation. Ansible syntax checks passed under
WSL; rendered Kubernetes probe configuration was checked.

## Storage incident and recovery

The image import temporarily crossed the existing kubelet hard free-space threshold. The available-space estimate before
import did not leave enough transient headroom. Kubelet evicted application pods, including PostgreSQL, ingress and
cert-manager; persistent volumes and data were retained. Image GC restored about 4 GiB, but the existing
`evictionMinimumReclaim=10%` required approximately 6 GiB free on the 40 GiB filesystem (5% hard threshold plus 10%
reclaim), preventing recovery.

The hard eviction thresholds stayed at 5%. Only minimum reclaim was bounded to 1 GiB using
`/var/lib/rancher/k3s/agent/etc/kubelet.conf.d/90-storage-recovery.conf`; k3s was restarted and DiskPressure cleared
normally without removing or bypassing its taint. The same drop-in is now kept in Ansible. All affected services
restarted successfully and all four TLS Certificates remained Ready.

Automatic image GC had removed the unstarted local radio image during pressure. It was reimported and pinned. Ansible
now streams `docker save` directly into containerd with the pin label, eliminating its former extra
`/tmp/radio-manager.tar` copy. The two unused Docker-only NGINX images downloaded during the preceding task were removed
after digest/consumer checks; Kubernetes uses separate containerd copies. No global prune, database cleanup or PVC
deletion was performed. Roughly 3.1 GiB remained free after recovery; this is a small shared VPS, so future image
imports/builds still require checking disk headroom.

The existing cold-cache quota is 5 GiB, with approximately 154 MiB used at the check. That quota exceeds current
physical free space; eventual cache growth could cause new disk pressure independently of probes. The cache policy and
existing files were not changed in this probe fix. Long-term storage capacity is a separate limitation from the observed
worker stability window.

This storage limitation was addressed later on the same date: approximately 5 GiB was reclaimed from historical
journals/private build cache, radio admission was bounded to 1 GiB with a 4 GiB free-space reserve, and all existing
audio/PVC data were preserved. See [disk cleanup and cache protection](disk-cache-budget-2026-11-19.md) for current
evidence and limits.

All five existing hostnames passed TLS verification and kept their expected root statuses after cluster recovery:
radio/MetalPlus/RadarPlus 200, dev 301, admin-dev 302.

## Recovery assets

`/root/radio-probe-fix-20261119/` contains the original Deployment JSON, scoped patch, original source files, benchmark
results, kubelet config backup, storage recovery scripts and observation log. The source CLI/probe changes were also
saved under `/opt/radio/app` after comparing the server source with the intended local manifest.

For application rollback, first reimport the original Docker `radio-manager:latest` into containerd with the pin label,
then use `rollback-patch.json` with `kubectl -n radio patch deployment radio --type=strategic --patch-file ...`. That
restores the previous images/probes and therefore reintroduces the timeout risk. Restore source files from
`source-before/` only if that rollback is needed. The storage drop-in has a separate rollback: remove it and restart k3s
only after enough free space exists for the former recovery target. Do not blindly reapply old percentage reclaim
settings on a nearly full disk.

References: [Kubernetes probes](https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/), [K3s kubelet drop-ins](https://docs.k3s.io/installation/configuration#kubelet-configuration-files), [containerd pin label semantics](https://github.com/containerd/containerd/discussions/12156).
