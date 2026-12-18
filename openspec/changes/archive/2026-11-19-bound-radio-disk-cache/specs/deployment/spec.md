## ADDED Requirements

### Requirement: Bounded diagnostics and safe import headroom

VPS provisioning SHALL cap persistent journals at 512 MiB with a 14-day maximum age and 6 GiB keep-free target. Cleanup
MUST use a saved plan and preserve databases, PVCs, uploads, working audio, current/rollback images and ambiguous
resources. Image import MUST fail before mutation when its disk headroom preflight fails.

#### Scenario: Historical diagnostics occupy disk

- **WHEN** cleanup is authorized
- **THEN** only archived journals and identity-checked unused private build cache from the explicit plan are removed
- **AND** application data, image inventory and volume identity remain unchanged

#### Scenario: Image import has insufficient capacity

- **WHEN** free disk cannot accommodate the image transfer/unpack reserve above the operating floor
- **THEN** deployment stops before import instead of triggering kubelet disk eviction
