/**
 * Limitador de peticiones en memoria, por isolate.
 *
 * No sustituye a un WAF ni a Cloudflare Rate Limiting: cada isolate tiene su
 * propio contador y se reinicia al reciclarse. Sirve como primera barrera
 * barata contra fuerza bruta y spam desde una misma IP, y no añade estado ni
 * dependencias.
 *
 * Para producción conviene combinarlo con una regla de rate limiting en
 * Cloudflare (por IP y por ruta).
 */

interface Bucket {
  count: number;
  resetAt: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Segundos que faltan para que se libere la ventana. */
  retryAfter: number;
  remaining: number;
}

const buckets = new Map<string, Bucket>();

/** Tope de entradas para que el Map no crezca sin control en un isolate. */
const MAX_BUCKETS = 5_000;

function pruneExpired(now: number): void {
  for (const [key, bucket] of buckets) {
    if (bucket.resetAt <= now) buckets.delete(key);
  }
}

/**
 * Cuenta una petición dentro de una ventana fija.
 *
 * @param key Identificador del cliente y del ámbito (por ejemplo `login:1.2.3.4`).
 * @param limit Peticiones permitidas por ventana.
 * @param windowMs Duración de la ventana en milisegundos.
 */
export function rateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  const current = buckets.get(key);

  if (!current || current.resetAt <= now) {
    if (buckets.size >= MAX_BUCKETS) {
      pruneExpired(now);
      // Si sigue lleno, descarta la entrada más antigua (Map conserva el
      // orden de inserción). Así el contador nunca crece sin control.
      if (buckets.size >= MAX_BUCKETS) {
        const oldest = buckets.keys().next().value;
        if (oldest) buckets.delete(oldest);
      }
    }
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfter: 0, remaining: limit - 1 };
  }

  if (current.count >= limit) {
    return {
      allowed: false,
      retryAfter: Math.max(1, Math.ceil((current.resetAt - now) / 1000)),
      remaining: 0,
    };
  }

  current.count += 1;
  return {
    allowed: true,
    retryAfter: 0,
    remaining: Math.max(0, limit - current.count),
  };
}

/** Libera el contador (por ejemplo tras un login correcto). */
export function resetRateLimit(key: string): void {
  buckets.delete(key);
}

/** IP del cliente, con fallback para desarrollo local. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  return (
    request.headers.get("cf-connecting-ip") ||
    (forwarded ? forwarded.split(",")[0]?.trim() : "") ||
    "local"
  );
}

/** Clave compuesta `ámbito:ip`. */
export function clientKey(request: Request, scope: string): string {
  return `${scope}:${clientIp(request)}`;
}

/** Respuesta 429 uniforme con `Retry-After`. */
export function tooManyRequests(
  retryAfter: number,
  message = "Demasiadas peticiones. Espera un momento e inténtalo de nuevo."
): Response {
  return new Response(JSON.stringify({ success: false, message }), {
    status: 429,
    headers: {
      "Content-Type": "application/json",
      "Retry-After": String(retryAfter),
    },
  });
}
