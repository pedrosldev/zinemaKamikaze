import { defineMiddleware } from "astro:middleware";
import { ADMIN_PASSWORD } from "astro:env/server";
import { initDb } from "./lib/db";
import { ADMIN_COOKIE, verifyAdminSession } from "./lib/auth";

/**
 * Endpoints que pueden llamarse sin sesión de admin.
 * Cualquier otro `/api/*` exige sesión válida.
 *
 * El antiguo flujo público de `register-review` por token ya no existe: la
 * taquilla pasa por `validate-and-select`, así que registrar críticas exige
 * sesión de admin.
 */
const PUBLIC_API = new Set<string>([
  "/api/admin-login",
  "/api/admin-logout",
  "/api/add-comment",
  "/api/add-expectation-comment",
  "/api/get-latest-movie",
  "/api/titles.json",
  "/api/selection-state",
  "/api/validate-and-select",
  "/api/confirm-selection",
  "/api/confirm-catalog-selection",
]);

/**
 * Cabeceras de seguridad para respuestas dinámicas.
 * `_headers` solo cubre archivos estáticos; el HTML y las APIs los sirve el
 * Worker, así que hay que añadirlas aquí también.
 */
const SECURITY_HEADERS: Record<string, string> = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(), microphone=(), camera=()",
  "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
};

// CSP solo en producción: en `astro dev` el HMR inyecta scripts inline y una
// política estricta los bloquearía. El resto de cabeceras sí aplican siempre.
if (import.meta.env.PROD) {
  SECURITY_HEADERS["Content-Security-Policy"] = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "script-src 'self'",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    "img-src 'self' data: blob: https://image.tmdb.org https://i.ytimg.com https://img.youtube.com",
    "connect-src 'self'",
    "media-src 'self'",
    "frame-src 'none'",
  ].join("; ");
}

function withSecurityHeaders(response: Response): Response {
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(name, value);
  }
  return response;
}

async function resolveCloudflareEnv(): Promise<any | null> {
  try {
    const { env } = await import("cloudflare:workers");
    return env ?? null;
  } catch {
    // En local (Node/Netlify) este módulo no existe.
    return null;
  }
}

/**
 * Resuelve la contraseña de admin sin valores por defecto públicos.
 * - Cloudflare: secreto del binding en runtime.
 * - Node/local: variable de entorno.
 * - Dev: `astro:env/server` (cargado desde .env por Astro, sin inline en build).
 */
function resolveAdminPassword(cfEnv: any): string | null {
  return (
    cfEnv?.ADMIN_PASSWORD ||
    (typeof process !== "undefined" ? process.env?.ADMIN_PASSWORD : undefined) ||
    ADMIN_PASSWORD ||
    null
  );
}

export const onRequest = defineMiddleware(async (context, next) => {
  const cfEnv = await resolveCloudflareEnv();

  // 1. Inicializar la base de datos (TiDB Cloud en Cloudflare, XAMPP en local).
  initDb(cfEnv ?? undefined);

  // 2. Resolver credenciales y validar la sesión firmada.
  const adminPassword = resolveAdminPassword(cfEnv);
  context.locals.adminPassword = adminPassword;

  const { url, cookies, redirect } = context;
  const pathname = url.pathname.replace(/\/+$/, "") || "/";
  const isAdmin = await verifyAdminSession(
    cookies.get(ADMIN_COOKIE)?.value,
    adminPassword
  );
  context.locals.adminAuthenticated = isAdmin;

  // 3. APIs: lista blanca explícita; el resto requiere sesión de admin.
  if (pathname.startsWith("/api/")) {
    if (PUBLIC_API.has(pathname) || isAdmin) {
      return withSecurityHeaders(await next());
    }

    return withSecurityHeaders(
      new Response(
        JSON.stringify({ success: false, message: "No autorizado" }),
        {
          status: 401,
          headers: { "Content-Type": "application/json" },
        }
      )
    );
  }

  // 4. Zona de administración.
  const isLoginPage = pathname === "/admin/login";
  if (pathname.startsWith("/admin") && !isLoginPage && !isAdmin) {
    return withSecurityHeaders(redirect("/admin/login"));
  }

  return withSecurityHeaders(await next());
});
