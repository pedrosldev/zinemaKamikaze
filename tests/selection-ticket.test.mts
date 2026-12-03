import test from "node:test";
import assert from "node:assert/strict";
import {
  createSelectionTicket,
  verifySelectionTicket,
} from "../src/lib/selectionTicket.ts";

const SECRET = "secreto-de-prueba-suficientemente-largo";

test("crea un ticket y devuelve el token y las películas ofrecidas", async () => {
  const ticket = await createSelectionTicket(SECRET, "token-abc", [1, 2, 3]);
  const payload = await verifySelectionTicket(SECRET, ticket);

  assert.ok(payload);
  assert.equal(payload.token, "token-abc");
  assert.deepEqual(payload.filmIds, [1, 2, 3]);
  assert.ok(payload.expiresAt > Math.floor(Date.now() / 1000));
});

test("rechaza un ticket manipulado", async () => {
  const ticket = await createSelectionTicket(SECRET, "token-abc", [1, 2, 3]);
  const [payload, signature] = ticket.split(".");
  const tampered = `${payload}.${signature.slice(0, -1)}0`;

  assert.equal(await verifySelectionTicket(SECRET, tampered), null);
});

test("rechaza un ticket firmado con otro secreto", async () => {
  const ticket = await createSelectionTicket("otro-secreto", "token-abc", [1, 2, 3]);

  assert.equal(await verifySelectionTicket(SECRET, ticket), null);
});

test("rechaza un ticket caducado", async () => {
  const ticket = await createSelectionTicket(SECRET, "token-abc", [1, 2, 3], -1);

  assert.equal(await verifySelectionTicket(SECRET, ticket), null);
});

test("rechaza valores vacíos o con formato incorrecto", async () => {
  assert.equal(await verifySelectionTicket(SECRET, undefined), null);
  assert.equal(await verifySelectionTicket(SECRET, ""), null);
  assert.equal(await verifySelectionTicket(SECRET, "sin.punto.de.mas"), null);
  assert.equal(await verifySelectionTicket(SECRET, "no-es-base64.firma"), null);
});
