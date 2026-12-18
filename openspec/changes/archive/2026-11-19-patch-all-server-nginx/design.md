## Context

The Ubuntu host is patched at 1.24.0-2ubuntu7.20. The retired community controller embeds NGINX 1.27.1 and serves five
hostnames across four Ingress resources. Radio is already unavailable because its application image cannot be pulled.
NetworkPolicy permits ingress from namespace ingress-nginx.

## Goals / Non-Goals

Patch every deployed NGINX definition and running instance on this server. Preserve routes, certificates, ACME solvers
and streaming settings. Application recovery and other servers are outside scope.

## Decisions

Use official NGINX Ingress Controller 5.8.0 (verified NGINX 1.31.9) in the existing namespace with a separate
nginx-secure class. A separate controller allows staging without rebuilding unsupported community code or changing
unrelated applications. Pin both ingress and radio images by digest. Translate annotations to nginx.org equivalents.
Keep the existing LoadBalancer Service identity and switch its selector only after staging tests pass. Ansible installs
the same standalone manifest; application kustomize does not own cluster-wide ingress resources.

## Risks / Trade-offs

- Annotation differences -> check rendered NGINX and compare every host before and after cutover.
- Certificate renewal class mismatch -> update all affected HTTP-01 issuers and preserve Secrets.
- Failed cutover -> retain resource exports and old deployment at zero replicas; restore selector and original Ingress
  resources if needed.
- Radio application failure -> validate the replacement NGINX independently and report the existing application outage
  separately.

## Migration Plan

Export current resources. Stage the supported controller and temporary Ingress copies without certificate-issuing
annotations. Test host routing directly against its pod. Switch the LoadBalancer selector, migrate original Ingress
resources and issuers, remove staging copies, disable the old webhook and scale down the retired controller. Verify no
old NGINX workers remain.
