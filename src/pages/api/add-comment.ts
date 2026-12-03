import type { APIRoute } from "astro";
import { addComment, getReviewById } from "../../lib/db";
import { clientKey, rateLimit, tooManyRequests } from "../../lib/rateLimit";

function json(body: unknown, status: number): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

export const POST: APIRoute = async ({ request }) => {
  const limit = rateLimit(clientKey(request, "comment"), 15, 10 * 60_000);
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

  const { review_id, author_name, content } = body ?? {};

  if (!review_id || !author_name || !content) {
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

  const reviewId = Number(review_id);
  if (!Number.isFinite(reviewId) || reviewId <= 0) {
    return json({ success: false, message: "Crítica no válida" }, 400);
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
    // Sin la crítica no hay dónde colgar el comentario: evita filas huérfanas.
    const review = await getReviewById(reviewId);
    if (!review) {
      return json({ success: false, message: "La crítica no existe" }, 404);
    }

    await addComment(reviewId, author_name.trim(), content.trim());

    return json(
      { success: true, message: "Comentario añadido correctamente" },
      200
    );
  } catch (error) {
    console.error("Error al añadir comentario:", error);
    return json(
      { success: false, message: "Error al procesar el comentario" },
      500
    );
  }
};
