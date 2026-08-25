/**
 * Cliente mínimo para la API de Zernio.
 * Endpoints verificados contra el spec real: https://zernio.com/openapi.json
 * (base URL real: https://zernio.com/api — NO api.zernio.com).
 *
 * Todas las llamadas usan la API key como Bearer token.
 */

const ZERNIO_API_BASE_URL =
  process.env.ZERNIO_API_BASE_URL ?? "https://zernio.com/api";

function getApiKey(): string {
  const key = process.env.ZERNIO_API_KEY;
  if (!key) {
    throw new Error("Falta la variable de entorno ZERNIO_API_KEY");
  }
  return key;
}

async function zernioFetch(
  path: string,
  method: "GET" | "POST" | "PATCH",
  body?: Record<string, unknown>
) {
  const res = await fetch(`${ZERNIO_API_BASE_URL}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${getApiKey()}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!res.ok) {
    const errorText = await res.text().catch(() => "");
    throw new Error(
      `Zernio API error ${res.status} en ${path}: ${errorText || res.statusText}`
    );
  }

  return res.json().catch(() => ({}));
}

async function zernioGet(path: string, params: Record<string, string>) {
  const query = new URLSearchParams(params).toString();
  return zernioFetch(`${path}?${query}`, "GET");
}

// Botón tipo "postback": Meta reenvía este `payload` en el webhook
// message.received cuando el usuario lo toca. Título máximo 20 caracteres
// (lo trunca Meta si es más largo).
export type PostbackButton = {
  type: "postback";
  title: string;
  payload: string;
};

/**
 * Envía un DM privado como respuesta a un comentario (la función nativa de
 * Instagram/Facebook "private reply" — exactamente el mecanismo comentario→DM).
 *
 * POST /v1/inbox/comments/{platformPostId}/{commentId}/private-reply
 *
 * `platformPostId` es el ID de la publicación en la plataforma (Instagram media ID
 * o Facebook post ID), NO el `postId` interno de Zernio.
 *
 * `buttons` (opcional, máx. 3): agrega botones a este mensaje. Útil para el
 * flujo "mensaje de apertura + clic → mensaje final" (ver lib/keywords.ts).
 */
export async function sendPrivateReply(
  platformPostId: string,
  commentId: string,
  accountId: string,
  message: string,
  buttons?: PostbackButton[]
) {
  return zernioFetch(
    `/v1/inbox/comments/${platformPostId}/${commentId}/private-reply`,
    "POST",
    { accountId, message, ...(buttons ? { buttons } : {}) }
  );
}

/**
 * Envía un mensaje dentro de una conversación de DM ya existente. Se usa
 * para el segundo paso del flujo de botón: cuando el usuario hace clic,
 * respondemos dentro de esa misma conversación con el contenido final.
 *
 * POST /v1/inbox/conversations/{conversationId}/messages
 */
export async function sendMessage(
  conversationId: string,
  accountId: string,
  message: string
) {
  return zernioFetch(
    `/v1/inbox/conversations/${conversationId}/messages`,
    "POST",
    { accountId, message }
  );
}

/**
 * Responde públicamente a un comentario (visible para todos, no es un DM).
 * POST /v1/inbox/comments/{postId}   con `commentId` en el body para
 * dirigir la respuesta a ese comentario específico.
 */
export async function replyToComment(
  postId: string,
  commentId: string,
  accountId: string,
  message: string
) {
  return zernioFetch(`/v1/inbox/comments/${postId}`, "POST", {
    accountId,
    commentId,
    message,
  });
}

export type ZernioPost = {
  platformPostId: string;
  url: string;
  thumbnail: string | null;
  caption: string;
  publishedAt: string | null;
};

// Formas mínimas de la respuesta real de GET /v1/posts que nos interesan
// (el objeto completo trae muchos más campos que no usamos aquí).
type RawZernioPlatform = {
  platformPostId?: string;
  platformPostUrl?: string;
  publishedAt?: string | null;
};
type RawZernioMediaItem = {
  thumbnail?: string | null;
  url?: string;
};
type RawZernioPost = {
  content?: string;
  scheduledFor?: string | null;
  mediaItems?: RawZernioMediaItem[];
  platforms?: RawZernioPlatform[];
};

/**
 * Lista los posts recientes publicados en Instagram, ya sincronizados por
 * Zernio (`source=external` = publicados directo en la app, no vía Zernio).
 * GET /v1/posts?source=external&accountId=...&sortBy=scheduled-desc
 *
 * Devuelve solo lo necesario para identificar el `platformPostId` de cada
 * video al momento de escribir reglas en lib/keywords.ts.
 */
export async function listRecentPosts(limit = 25): Promise<ZernioPost[]> {
  const accountId = process.env.ZERNIO_ACCOUNT_ID;
  if (!accountId) {
    throw new Error("Falta la variable de entorno ZERNIO_ACCOUNT_ID");
  }

  const data = await zernioGet("/v1/posts", {
    source: "external",
    accountId,
    sortBy: "scheduled-desc",
    limit: String(limit),
  });

  const posts: RawZernioPost[] = data.posts ?? [];

  return posts
    .map((post): ZernioPost | null => {
      const platform = post.platforms?.[0];
      if (!platform?.platformPostId) return null;

      return {
        platformPostId: platform.platformPostId,
        url: platform.platformPostUrl ?? "",
        thumbnail: post.mediaItems?.[0]?.thumbnail ?? null,
        caption: post.content ?? "",
        publishedAt: platform.publishedAt ?? post.scheduledFor ?? null,
      };
    })
    .filter((p): p is ZernioPost => p !== null);
}
