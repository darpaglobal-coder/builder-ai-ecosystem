# NetworkCore International Operations Platform

This branch contains a Cloudflare Workers-compatible edge API and a static operations console.

## Included
- International operations shell with explicit planning/readiness boundaries.
- High-range decimal arithmetic using a decimal coefficient and BigInt base-10 exponent.
- API endpoints: GET /api/health, POST /api/compute, POST /api/jobs/run.
- Bounded numeric benchmark (1–5,000 iterations).
- 16 KB request-body limit, same-origin API behavior, browser security headers, and no embedded secrets.
- Stateless runtime; no provider credentials, external integrations, persistent storage, payments, or privileged execution.

## Local development and tests
From the repository root:

1. `cd networkcore-platform`
2. `npm install`
3. `npm test` — runs API, bounds, security-header, and 5,000 deterministic arithmetic stress cases.
4. `npm run dev` — starts the local Wrangler development server.

Example request:
`{"operation":"multiply","left":"1e100000","right":"2.5e-40"}`

## Cloudflare preview / production gate
This repository is configured for Workers Static Assets with a Worker-first route so the API is handled by the Worker and static files are served through the ASSETS binding.

Before deploying to any Cloudflare account:
- Confirm the intended Cloudflare account, zone, Worker name, route and environment.
- Review costs, CPU limits, abuse controls, and expected international traffic.
- Add only necessary secrets and least-privilege provider credentials through Cloudflare's secret manager; never commit them.
- Provision D1 / Durable Objects / Queues / R2 only after the data model, retention, access controls, and costs are approved.
- Add durable job state, idempotency, retries, dead-letter handling, quotas, observability, backups, and rollback.
- Complete jurisdiction-specific privacy, retention, and cross-border transfer reviews.
- Require explicit owner approval before running `npx wrangler deploy`.

No production deployment, billing activation, DNS change, resource provisioning, or provider connection has been performed.
