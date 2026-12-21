# NetworkCore International Operations Platform

This branch adds a Cloudflare Workers-compatible edge API and a static operations console.

## Included
- International workspace directory shell (inventory only; not a claim of country approvals or live presence).
- High-range decimal arithmetic using a decimal coefficient and BigInt base-10 exponent.
- API endpoints: GET /api/health, POST /api/compute, POST /api/jobs/run.
- Bounded numeric benchmark (1–5,000 iterations).
- Explicitly stateless runtime; no provider credentials, external integrations, persistent storage, payments, or privileged execution.

## Local / Cloudflare preview
1. Install Wrangler in your own development environment.
2. From the repository root run `npx wrangler dev`.
3. Open the local URL; test `/api/health`.
4. POST JSON to `/api/compute`, e.g. `{"operation":"multiply","left":"1e100000","right":"2.5e-40"}`.
5. Do not deploy to a live Cloudflare account until bindings, access policies, privacy, cost limits, and owner approval are reviewed.

## Cloudflare production work still required
- Configure authenticated provider connectors with least-privilege scopes.
- Provision and test D1 / Durable Objects / Queues / R2 only where justified.
- Add durable job state, idempotency, retries, dead-letter handling, quotas, abuse controls, observability, backups, and regional/legal data controls.
- Add jurisdiction-specific privacy, retention, and transfer controls.
- Establish staged deployment, rollback, and incident response.

No API keys or secrets belong in this repository.
