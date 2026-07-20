---
name: API server build & delete constraints
description: esbuild bundling limits and FK-safe delete pattern for the Express API
---

1. No direct `zod` import in api-server route files — the esbuild bundle externals don't include it. Use the shared param/body schemas already imported from workspace libs, or manual validation.
**Why:** importing zod directly crashes the bundled server at runtime even though tsc passes.

2. DELETE endpoints must detach/delete dependents inside `db.transaction`: nullify optional FKs (orders.workerId, orders.customerId), hard-delete required-FK children (worker_hours rows, payments rows) before deleting the parent.
**Why:** schema FKs have no ON DELETE CASCADE; raw deletes 500 with FK violations (hit twice: workers with orders, workers with logged hours).

**How to apply:** when adding any new child table with a FK, update the parent's delete route in the same change.
