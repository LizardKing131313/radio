## MODIFIED Requirements

### Requirement: Admin web client

The admin web client SHALL provide an authenticated link to the self-hosted production log viewer without embedding a
Grafana password or Kubernetes credential in frontend assets.

#### Scenario: Operator opens production logs

- **WHEN** an authenticated operator activates the admin log action
- **THEN** the browser opens `/logs/` in a new tab
- **AND** Grafana performs its own authentication
