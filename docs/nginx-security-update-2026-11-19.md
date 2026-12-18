# NGINX security update on 5.45.94.101

The 2026-11-18 upstream security fixes require NGINX 1.30.7/1.31.9 or a vendor backport:
<https://nginx.org/en/security_advisories.html>.
Ubuntu 24.04 fixes CVE-2026-123633 in `1.24.0-2ubuntu7.20`:
<https://ubuntu.com/security/CVE-2026-123633>.

## Deployment

- Host: Ubuntu `nginx` and `nginx-common` updated to `1.24.0-2ubuntu7.20`; running binary restarted and config
  validated.
- Ingress: official `nginx/nginx-ingress:5.8.0` contains NGINX `1.31.9`, pinned by digest in
  `deploy/ingress-controller.yaml`.
- Radio: `nginx:1.30.7-alpine`, pinned by digest in `deploy/k8s/app.yaml`.
- Retired community controller: deployment retained at zero replicas for rollback; its admission webhook removed.

Apply the standalone ingress manifest before the application kustomize root. Namespace `ingress-nginx` and the existing
LoadBalancer Service identity are retained for NetworkPolicy and routing compatibility. The supported controller uses
class `nginx-secure` and `nginx.org/*` annotations. Global request and response buffering remain disabled for streaming.

For HTTP-01 use `acme.cert-manager.io/http01-edit-in-place: "true"` on the application Ingress. Existing server issuers
also have DNS-specific solvers naming the matching Ingress, followed by a `nginx-secure` fallback. This prevents
separate solver Ingress resources from colliding with existing host ownership. TLS Secrets are preserved.

## Evidence

Before cutover the replacement controller passed `nginx -t`; all five hosts passed TLS validation and retained identical
certificate SHA256 fingerprints. A temporary HTTP-01 solver returned an exact test response over plain HTTP without
redirect. The test resources were removed.

After cutover: `metalplus.shop` and `radarplus.shop` returned 200; `dev.radarplus.shop` returned 301;
`admin-dev.radarplus.shop` returned 302. Radio initially remained unavailable because `radio-manager:latest` was absent
from k3s. Importing its unchanged cached Docker image restored the radio pod to 7/7 Ready. The live radio NGINX reported
1.30.7 and passed `nginx -t`.

During observation, prefetch and queue-player each restarted once following 5-second liveness probe timeouts. The pod
subsequently returned to 7/7 Ready. API, FFmpeg, Liquidsoap, search and NGINX had no restarts at that check. This does
not establish long-term application stability; worker/probe tuning remains outside this NGINX security update.

Final radio checks: `/`, `/player`, `/admin`, `/api/health`, TS/fMP4 master playlists (`/hls/{ts,mp4}/playlist.m3u8`)
and 64k variant playlists all returned 200. A byte-range request against a real HLS TS segment returned 206. All four
TLS Certificates remained Ready. HTTPS negotiated HTTP/2 on the patched ingress. Only three NGINX master processes
remained: patched host, supported ingress and patched radio container. The running host executable SHA256 matched the
installed patched binary.

Local validation: `make SHELL=C:/msys64/usr/bin/bash.exe ci` passed, including 126 Python tests (1 skipped), frontend
checks/build and strict OpenSpec validation. `kubectl kustomize deploy` rendered successfully. Ansible `--syntax-check`
passed under WSL. The explicit MSYS shell is needed for make in this Windows environment. Patched app/ingress/issuer
manifests were also saved in `/opt/radio/app`, with original source files backed up under the rollback directory.

## Rollback

Server exports are under `/root/nginx-security-all-20261119/`, including original Ingress/Issuer JSON, old controller
resources, webhook and radio deployment. Earlier host NGINX config backup is `/root/nginx-security-20261119-111250/`.

For an ingress rollback, restore the original Ingress and Issuer definitions from these exports, restore
`old-webhook.yaml`, scale `deployment/ingress-nginx-controller` to one replica, wait for readiness, then restore the
LoadBalancer selector to its original three `app.kubernetes.io/*` labels from `old-ingress.yaml`. Stop the replacement
only after the old controller is ready and host checks pass. This reintroduces an old NGINX binary; keep its HTTP/2
mitigation enabled and treat rollback as temporary.

Other host applications, databases, cache PVCs and TLS key material were not replaced.
