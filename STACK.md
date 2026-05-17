# News Flow — Stack

The stack is chosen to fit a scheduled pipeline workload (see REQUIREMENTS.md) under a $10–20/month cap, while maximising learning value on genuinely modern technologies.

## Stack at a glance

| Layer | Choice |
|---|---|
| Runtime (production) | Cloudflare Workers (workerd) |
| Durable execution | Cloudflare Workflows |
| HTTP framework | Hono |
| In-process orchestration | Effect.ts |
| LLM calls | Vercel AI SDK (or Anthropic SDK directly) |
| Database | Cloudflare D1 + Drizzle ORM |
| Object storage | Cloudflare R2 |
| Vector dedup | Cloudflare Vectorize |
| Async messaging | Cloudflare Queues |
| LLM observability / caching | Cloudflare AI Gateway |
| Infrastructure as code | Alchemy |
| Tooling (install, scripts, unit tests) | Bun |
| Local Worker dev | `wrangler dev` |
| Integration tests | Vitest + `@cloudflare/vitest-pool-workers` |

## Why this shape

The workload is a daily cron that fans out fetchers, deduplicates, scores items with an LLM, and writes a digest. That is a static pipeline with LLM steps, not an agent — so the stack optimises for parallel I/O, typed errors, durable retries, and cheap idle cost.

Cloudflare's serverless edge handles the cost target (~$0–3/month infra), leaving the AI budget for Haiku-class scoring. Effect handles the in-step orchestration that the pipeline actually needs (parallel fan-out, schema parsing, per-call retry, typed errors). Workflows handles the cross-step durability that Effect cannot — the two compose cleanly once the boundary is respected.

## Architectural boundaries

These are the rules that keep the stack coherent. Crossing them creates subtle bugs.

### Effect vs Cloudflare Workflows

- `step.do` boundaries own **durability** (cross-step retry, persisted state).
- Effect owns **in-process orchestration inside a step** (parallelism, typed errors, per-call retry, schema parsing).
- Never try to retry across `step.do` boundaries with Effect — Worker eviction kills in-memory state.
- Effect.Ref, Fiber, and Schedule state do not survive between steps. Persist anything that must cross a step boundary via the step's return value.

### Bun vs workerd

- Production code runs on **workerd**, not Bun. Bun runtime APIs (`Bun.serve`, `bun:sqlite`) do not exist on Workers.
- Bun is the tooling layer: package install, `alchemy.run.ts` deploys, unit tests of pure logic, one-off scripts.
- Local dev uses `wrangler dev` (workerd), not `bun run` — keeps dev close to prod.
- Integration tests touching D1/R2/bindings run in workerd via `@cloudflare/vitest-pool-workers`. `bun test` is for pure logic only.
- Never import `bun:*` modules in `src/` — they will bundle and fail in production.

### Mastra is intentionally absent

The workload does not need an agent framework. LLM calls are single-purpose (score, summarise, propose experiment topics) and use structured output via the AI SDK. Adding an agent loop would burn tokens on tool-selection reasoning the pipeline does not need.

## Component notes

### Cloudflare Workers + Workflows

- Enable `compatibility_flags: ["nodejs_compat_v2"]` — required for Effect platform modules.
- Watch bundle size: free plan is 3 MB, paid is 10 MB. Effect adds ~150–250 KB; tree-shake by importing specific modules rather than barrel files.
- Workflows step bodies must return JSON-serialisable values — do not return Effect Refs or Fibers from a step.

### Effect.ts

- Use Layers to inject Cloudflare bindings as services (D1, R2, Vectorize, AI Gateway). Provide once per step entry point.
- Use `Effect.Schema` (or Zod with `Schema.parse` at boundaries) for parsing RSS, API responses, and LLM JSON outputs.
- `Effect.forEach(items, …, { concurrency: N })` for the scoring fan-out with a bounded parallel limit.
- `Schedule.exponential` composed with `Schedule.recurs(N)` for per-call retry to Anthropic and flaky scrapers.

### Hono

- HTTP entry for the web app (digest view, engagement tracking, settings, OAuth callbacks).
- Use `@hono/zod-openapi` for typed routes — pairs with the contract-first API skill.
- Run Effect inside handlers via `Effect.runPromise(program.pipe(Effect.provide(Layer)))`.

### Drizzle ORM + D1

- D1 binding wrapped as an Effect service Layer.
- Drizzle Kit migrations run via `bun drizzle-kit generate` and `bun ./scripts/migrate.ts`.
- Migrations dir referenced from `wrangler.jsonc` (Alchemy generates this).

### Alchemy

- All infrastructure lives in `alchemy.run.ts` at the project root.
- Run `bun ./alchemy.run.ts` to apply, `bun ./alchemy.run.ts --destroy` to tear down.
- State stored locally during development; move to R2 once CI/CD is in place.
- Generates `wrangler.jsonc` for use with `wrangler dev`.

### Bun

- Use the text lockfile (`bun.lock`) for readable diffs.
- CI uses `oven-sh/setup-bun@v2`.
- Keep Bun workspaces out for now — single package is simpler. Reach for pnpm if the project ever splits into multiple packages.

### LLM choice

- Anthropic Haiku-class for bulk scoring (cheap, fast, structured output works well).
- Route through Cloudflare AI Gateway for caching, rate limiting, and observability — counts toward the AI Gateway free tier and saves repeat calls when the same article hits multiple sources.
- Use prompt caching on the interest-profile context block.

## Scripts shape

```json
{
  "scripts": {
    "deploy": "bun ./alchemy.run.ts",
    "destroy": "bun ./alchemy.run.ts --destroy",
    "dev": "wrangler dev",
    "test:unit": "bun test",
    "test:workers": "vitest --project workers",
    "typecheck": "tsc --noEmit",
    "db:generate": "bun drizzle-kit generate",
    "db:migrate": "bun ./scripts/migrate.ts"
  },
  "packageManager": "bun@1.x"
}
```

## What we explicitly chose not to use

| Tool | Reason |
|---|---|
| Mastra | Workload is a pipeline, not an agent — framework overhead without benefit. |
| SST | AWS-leaning; for a CF-only project, Alchemy is more direct and tracks new CF features faster. |
| FastAPI / Python | TS gives a better cost story on edge runtimes; the AI ecosystem gap has closed for our use case. |
| Trigger.dev | Cloudflare Workflows covers the same durability need without adding another vendor. |
| LangChain / LlamaIndex | LLM calls here are single-purpose structured-output calls. AI SDK + Zod/Schema is enough. |
