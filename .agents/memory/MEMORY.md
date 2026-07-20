# Memory Index

- [Drizzle numeric columns](drizzle-numeric-strings.md) — numeric cols (hourlyRate, price) require String() on insert/update or typecheck fails; API returns them as strings.
- [API server constraints](api-server-constraints.md) — esbuild bundle: no direct zod import in routes; FK deletes need transactional detach/delete of dependents first.
- [Worker barcode portal](worker-barcode-portal.md) — worker badges use WRK-XXX (Code 39); scan page routes them to /worker/:id which renders outside the main Layout.
- [Auth system](auth-system.md) — session-based auth: admin password + worker barcode; in-memory store; restart clears sessions; ADMIN_PASSWORD env var (default "admin").
