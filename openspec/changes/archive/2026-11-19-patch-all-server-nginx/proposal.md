## Why

NGINX security fixes published on 2026-11-18 are missing from the radio image and retired ingress-nginx controller. Disabling HTTP/2 is only a temporary mitigation.

## What Changes

- Pin the radio NGINX image to a patched release.
- Replace retired ingress-nginx with the official NGINX Ingress Controller containing NGINX 1.31.9, preserving host routes, TLS, streaming settings and ACME renewal.
- Keep a repeatable controller manifest and provisioning path; retain server-side rollback backups.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `deployment`: require patched NGINX images and supported ingress provisioning.

## Impact

Kubernetes manifests, Ansible provisioning and runtime documentation. Validate manifests and NGINX configuration before switching traffic, compare all existing host responses, verify TLS and image digests, then run `make ci`. Existing unrelated workspace changes and the broken radio application image remain outside this security update.
