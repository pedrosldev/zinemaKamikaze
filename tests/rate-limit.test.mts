import test from "node:test";
import assert from "node:assert/strict";
import { rateLimit, resetRateLimit } from "../src/lib/rateLimit.ts";

test("permite hasta el límite y después bloquea con retryAfter", () => {
  const key = `test:${Date.now()}:${Math.random()}`;

  assert.equal(rateLimit(key, 2, 60_000).allowed, true);
  assert.equal(rateLimit(key, 2, 60_000).allowed, true);

  const blocked = rateLimit(key, 2, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfter > 0);
  assert.equal(blocked.remaining, 0);
});

test("reset libera el contador", () => {
  const key = `test:${Date.now()}:${Math.random()}`;

  rateLimit(key, 1, 60_000);
  assert.equal(rateLimit(key, 1, 60_000).allowed, false);

  resetRateLimit(key);
  assert.equal(rateLimit(key, 1, 60_000).allowed, true);
});

test("una ventana caducada vuelve a permitir peticiones", async () => {
  const key = `test:${Date.now()}:${Math.random()}`;

  rateLimit(key, 1, 1);
  await new Promise((resolve) => setTimeout(resolve, 5));

  assert.equal(rateLimit(key, 1, 1).allowed, true);
});
