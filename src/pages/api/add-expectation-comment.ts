import type { APIRoute } from "astro";
import { addExpectationComment } from "../../lib/db";
import { getMovieById } from "../../lib/catalogUtils";
import { clientKey, rateLimit, tooManyRequests } from "../../lib/rateLimit";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const limit = rateLimit(
    clientKey(request, "expectation-comment"),
    15,
    10 * 60_000
  );
  if (!limit.allowed) {
    return tooManyRequests(
      limit.retryAfter,
      "Has enviado demasiados comentarios. Espera unos minutos."
    );
  }

  let body: any;
  try {
    body = await request.json();
  } catch {
    return json({ success: false, message: "JSON no válido" }, 400);
  }

  const { film_id, author_name, content } = body ?? {};

  if (!film_id || !author_name || !content) {
    return json(
      { success: false, message: "Faltan campos obligatorios" },
      400
    );
  }

  if (typeof author_name !== "string" || typeof content !== "string") {
    return json(
      { success: false, message: "El nombre y el comentario deben ser texto" },
      400
    );
  }

  const filmId = Number(film_id);
  if (!Number.isFinite(filmId) || filmId <= 0) {
    return json({ success: false, message: "Película no válida" }, 400);
  }

  if (author_name.trim().length === 0 || author_name.length > 100) {
    return json(
      { success: false, message: "El nombre debe tener entre 1 y 100 caracteres" },
      400
    );
  }

  if (content.trim().length === 0 || content.length > 2000) {
    return json(
      {
        success: false,
        message: "El comentario debe tener entre 1 y 2000 caracteres",
      },
      400
    );
  }

  try {
    // El film_id debe existir en el catálogo canónico.
    if (!getMovieById(filmId)) {
      return json({ success: false, message: "Película no válida" }, 404);
    }

    await addExpectationComment(filmId, author_name.trim(), content.trim());

    return json(
      { success: true, message: "Comentario añadido correctamente" },
      200
    );
  } catch (error) {
    console.error("Error al añadir comentario de expectativa:", error);
    return json(
      { success: false, message: "Error al procesar el comentario" },
      500
    );
  }
};
