---
name: Drizzle numeric columns are strings
description: How to handle numeric() columns on insert/update and reads in this project
---

Rule: Drizzle `numeric()` columns (e.g. workers.hourlyRate, orders.price/paidAmount, worker_hours amounts) are typed as `string`. Convert with `String(value)` on insert/update, and `Number(value)` when returning JSON that the OpenAPI spec declares as number.

**Why:** tsc fails with "Type 'number' is not assignable to type 'string | SQL...'" and, at runtime, responses silently carry strings that break frontend arithmetic. This bit us in workers create/update routes.

**How to apply:** any route writing a numeric column: spread the body, override numeric fields with `String()` (skip when undefined). Any route reading them for a `type: number` API field: wrap in `Number()`.
