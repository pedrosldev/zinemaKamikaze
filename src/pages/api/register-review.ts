// src/pages/api/register-review.ts
import type { APIRoute } from "astro";
import { insertReview } from "../../lib/db";
import { sanitizeVibe } from "../../lib/vibes";

export const prerender = false;

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

/**
 * Registra una crítica nueva.
 *
 * Solo lo usa el panel de admin: el antiguo flujo público por token quedó
 * sustituido por /api/validate-and-select. Mantenerlo abierto permitía
 * consumir una ronda con una película arbitraria y texto de crítica
 * prerrellenado.
 */
export const POST: APIRoute = async ({ request, locals }) => {
  if (locals.adminAuthenticated !== true) {
    return json({ message: "No autorizado" }, 401);
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ message: "JSON no válido" }, 400);
  }

  const filmId = Number(body?.film_id);
  if (!Number.isFinite(filmId) || filmId <= 0) {
    return json({ message: "El film_id es obligatorio" }, 400);
  }

  const title = typeof body.title === "string" ? body.title.trim().slice(0, 255) : "";
  if (!title) {
    return json({ message: "El title es obligatorio" }, 400);
  }

  const selectedBy =
    typeof body.selected_by === "string" && body.selected_by.trim()
      ? body.selected_by.trim().slice(0, 100)
      : "Admin";

  const watchedDate =
    typeof body.watched_date === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(body.watched_date)
      ? body.watched_date
      : new Date().toISOString().split("T")[0];

  try {
    await insertReview(
      filmId,
      title,
      Number(body.year) || 0,
      typeof body.review === "string" ? body.review.slice(0, 10000) : null,
      sanitizeVibe(body.vibe),
      typeof body.poster === "string" ? body.poster.slice(0, 500) : "",
      true, // viewing_period
      null, // expectation_mood
      selectedBy,
      typeof body.youtube_id === "string"
        ? body.youtube_id.slice(0, 50)
        : null,
      watchedDate
    );

    return json({ message: "Review guardada exitosamente" }, 200);
  } catch (error) {
    console.error(error);
    return json({ message: "Error al guardar la review" }, 500);
  }
};
