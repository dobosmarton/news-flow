# News Flow

A daily Tech & AI digest pipeline. Aggregates articles, videos, podcasts, and books from configured sources, scores them with an LLM, and surfaces the most relevant content in a web app.

See [REQUIREMENTS.md](./REQUIREMENTS.md) and [STACK.md](./STACK.md) for detailed specs, and [PHASES.md](./PHASES.md) for the implementation roadmap.

## Quickstart

```bash
# Install dependencies and set up git hooks
bun install

# Start the worker locally (requires wrangler.jsonc — generated after deploy)
bun run dev

# Provision Cloudflare infrastructure and generate wrangler.jsonc
bun run deploy

# Tear down all Cloudflare resources
bun run destroy
```

## Development

```bash
# Type-check all workspaces
bun run typecheck

# Lint and format all workspaces
bun run lint
bun run format

# Run all tests
bun run test

# Run only worker integration tests (requires wrangler.jsonc)
bun run --filter @news-flow/worker test:workers

# Generate and apply DB migrations
bun run --filter @news-flow/worker db:generate
bun run --filter @news-flow/worker db:migrate
```

## Repository layout

```
apps/worker/   — Cloudflare Worker: Hono API, Workflows, Effect pipeline
apps/web/      — React + Vite SPA (served by the worker)
packages/shared/ — Drizzle schema, Zod/OpenAPI contracts (no env-specific types)
alchemy.run.ts — Infrastructure as code (Cloudflare resources)
```

## Environment variables

Copy `.env.example` to `.env.local` (added in Phase 1) and fill in the required values.

## Budget

Total monthly target: **$10–20** across AI inference, infrastructure, and APIs.
