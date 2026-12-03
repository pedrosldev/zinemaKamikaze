/**
 * Ticket firmado para el modo triple elección.
 *
 * `validate-and-select` sortea tres películas y devuelve un ticket que ata
 * esas tres opciones al token de la ronda. `confirm-selection` solo acepta una
 * película que venga dentro del ticket y con la firma intacta, así que ya no
 * se puede confirmar cualquier película del catálogo ni reutilizar el ticket
 * para otra ronda.
 *
 * La firma usa el mismo secreto que las sesiones de admin (ADMIN_PASSWORD),
 * que nunca viaja al cliente. Rotar la contraseña invalida los tickets
 * abiertos, algo aceptable porque duran minutos.
 */

const encoder = new TextEncoder();

export interface SelectionTicketPayload {
  token: string;
  filmIds: number[];
  expiresAt: number;
}

const TICKET_VERSION = 1;
const DEFAULT_TTL_SECONDS = 15 * 60;

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

async function sign(secret: string, payload: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    encoder.encode(payload)
  );
  return toBase64Url(new Uint8Array(signature));
}

/** Comparación en tiempo constante entre dos cadenas. */
function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

/** Crea `<payload>.<firma>` para las películas ofrecidas. */
export async function createSelectionTicket(
  secret: string,
  token: string,
  filmIds: number[],
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): Promise<string> {
  const payload = toBase64Url(
    encoder.encode(
      JSON.stringify({
        v: TICKET_VERSION,
        token,
        filmIds,
        expiresAt: Math.floor(Date.now() / 1000) + ttlSeconds,
      })
    )
  );
  const signature = await sign(secret, payload);
  return `${payload}.${signature}`;
}

/** Verifica firma, caducidad y forma del ticket. */
export async function verifySelectionTicket(
  secret: string,
  ticket: string | undefined
): Promise<SelectionTicketPayload | null> {
  if (!ticket) return null;

  const parts = ticket.split(".");
  if (parts.length !== 2) return null;

  const [payload, signature] = parts;
  const expected = await sign(secret, payload);
  if (!constantTimeEqual(signature, expected)) return null;

  let decoded: any;
  try {
    decoded = JSON.parse(new TextDecoder().decode(fromBase64Url(payload)));
  } catch {
    return null;
  }

  if (
    decoded?.v !== TICKET_VERSION ||
    typeof decoded.token !== "string" ||
    !Array.isArray(decoded.filmIds) ||
    !Number.isFinite(decoded.expiresAt)
  ) {
    return null;
  }

  if (decoded.expiresAt <= Math.floor(Date.now() / 1000)) return null;

  const filmIds = decoded.filmIds
    .map((id: unknown) => Number(id))
    .filter((id: number) => Number.isFinite(id));

  if (filmIds.length === 0) return null;

  return { token: decoded.token, filmIds, expiresAt: decoded.expiresAt };
}
