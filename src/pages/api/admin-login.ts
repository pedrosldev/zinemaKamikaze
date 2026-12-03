import type { APIRoute } from "astro";
import {
  ADMIN_COOKIE,
  ADMIN_SESSION_TTL,
  LEGACY_ADMIN_COOKIE,
  createAdminSession,
  safeCompare,
} from "../../lib/auth";
import {
  clientKey,
  rateLimit,
  resetRateLimit,
  tooManyRequests,
} from "../../lib/rateLimit";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const POST: APIRoute = async ({
  request,
  cookies,
  locals,
  url,
}) => {
  const loginKey = clientKey(request, "login");
  const limit = rateLimit(loginKey, 10, 15 * 60_000);
  if (!limit.allowed) {
    return tooManyRequests(
      limit.retryAfter,
      "Demasiados intentos. Espera antes de volver a probar."
    );
  }

  let password: unknown;
  try {
    ({ password } = await request.json());
  } catch {
    return json({ success: false, message: "JSON no válido" }, 400);
  }

  try {
    const adminPassword = locals.adminPassword;

    if (!adminPassword) {
      return json(
        { success: false, message: "Administración no configurada" },
        503
      );
    }

    if (typeof password !== "string" || !safeCompare(password, adminPassword)) {
      return json({ success: false, message: "Contraseña incorrecta" }, 401);
    }

    resetRateLimit(loginKey);

    const session = await createAdminSession(adminPassword);

    cookies.set(ADMIN_COOKIE, session, {
      httpOnly: true,
      secure: url.protocol === "https:",
      sameSite: "strict",
      maxAge: ADMIN_SESSION_TTL,
      path: "/",
    });

    // Cookie antigua: guardaba la contraseña en claro. Se elimina siempre.
    cookies.delete(LEGACY_ADMIN_COOKIE, { path: "/" });

    return json({ success: true }, 200);
  } catch (error) {
    console.error("Error en admin-login:", error);
    return json({ success: false, message: "Error en el servidor" }, 500);
  }
};
