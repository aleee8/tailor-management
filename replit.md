# نظام إدارة محل الخياطة

نظام إدارة متكامل لمحل خياطة يشمل الطلبيات والزبائن والعمال والحسابات والتقارير.

## Run & Operate

- `pnpm --filter @workspace/api-server run dev` — run the API server (port 8080)
- `pnpm --filter @workspace/tailor-shop run dev` — run the frontend (port 21771)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from the OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- Required env: `DATABASE_URL` — Postgres connection string

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9
- Frontend: React + Vite + Tailwind v4, Wouter routing, RTL Arabic
- API: Express 5 with Zod validation
- DB: PostgreSQL + Drizzle ORM
- Validation: Zod (`zod/v4`), `drizzle-zod`
- API codegen: Orval (from OpenAPI spec)
- Build: esbuild (CJS bundle)

## Where things live

- `lib/api-spec/openapi.yaml` — source of truth for all API contracts
- `lib/db/src/schema/` — DB schema (customers, workers, orders, payments)
- `artifacts/api-server/src/routes/` — Express route handlers
- `artifacts/tailor-shop/src/` — React frontend (Arabic RTL)

## Architecture decisions

- All Arabic RTL UI — dir="rtl" on HTML root, Noto Sans Arabic font
- Barcode scanner support: `/scan` page auto-focuses an input; scanning calls `GET /api/orders/scan/:orderNumber`
- Order number format: `ORD-00001` (auto-generated sequential)
- Numeric fields (price, paidAmount, amount) stored as `numeric` in DB → string in Drizzle → converted to Number in routes
- Two PCs on same network access the same web app via browser

## Product

- **لوحة التحكم** — dashboard with KPIs, recent activity, worker performance
- **الطلبيات** — order management with status tracking, barcode labels, payments
- **الزبائن** — customer directory with full order history
- **العمال** — 11 workers, specialties, performance tracking
- **المدفوعات** — outstanding balances, partial payment recording
- **التقارير** — daily income charts, top customers, status breakdown
- **مسح الباركود** — scan bag barcodes to instantly look up orders

## User preferences

- Arabic-first UI (everything in Arabic)
- RTL layout throughout
- Two computers in the same shop network

## Gotchas

- After any schema change: run `pnpm --filter @workspace/db run push` then restart the API server
- After any OpenAPI spec change: run `pnpm --filter @workspace/api-spec run codegen` then restart the frontend
- Drizzle `numeric` columns store as strings — always convert to/from Number in routes

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
