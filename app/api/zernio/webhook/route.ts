import { NextRequest, NextResponse } from "next/server";
import { verifyZernioSignature } from "@/lib/verifySignature";
import { matchRule, matchButtonPayload, ruleButtonPayload } from "@/lib/keywords";
import { sendPrivateReply, replyToComment, sendMessage } from "@/lib/zernio";

/**
 * Formas reales de los eventos de Zernio que este webhook maneja
 * (schemas WebhookPayloadComment y WebhookPayloadMessage en
 * https://zernio.com/openapi.json).
 */
type CommentReceivedEvent = {
  id: string;
  event: "comment.received";
  comment: {
    id: string; // commentId
    postId: string | null; // ID interno de Zernio (puede ser null)
    platformPostId: string; // ID de la publicación en Instagram/Facebook
    platform: string;
    text: string;
    author: {
      id: string;
      username?: string;
    };
  };
  account: {
    id: string; // accountId
  };
  timestamp: string;
};

type MessageReceivedEvent = {
  id: string;
  event: "message.received";
  message: {
    id: string;
    conversationId: string;
    direction: "incoming" | "outgoing";
    text: string | null;
    sender: { id: string };
  };
  conversation: { id: string };
  account: { id: string };
  metadata?: {
    postbackPayload?: string;
    postbackTitle?: string;
  } | null;
  timestamp: string;
};

type ZernioEvent =
  | CommentReceivedEvent
  | MessageReceivedEvent
  | { event: string };

// Deduplicación simple en memoria (best-effort). En una función serverless
// la instancia puede reciclarse en cualquier momento, así que esto NO es una
// garantía absoluta contra duplicados, solo reduce el caso común de reintentos
// inmediatos del webhook. Para garantías fuertes, guardar el id del evento en
// una DB (ej. Supabase) como hace ZernFlow.
const processedEventIds = new Set<string>();

export async function POST(req: NextRequest) {
  const rawBody = await req.text();
  const signature = req.headers.get("x-zernio-signature");
  const secret = process.env.ZERNIO_WEBHOOK_SECRET;

  if (!secret) {
    console.error("Falta ZERNIO_WEBHOOK_SECRET en las variables de entorno");
    return NextResponse.json({ error: "server misconfigured" }, { status: 500 });
  }

  if (!verifyZernioSignature(rawBody, signature, secret)) {
    return NextResponse.json({ error: "invalid signature" }, { status: 401 });
  }

  let event: ZernioEvent;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return NextResponse.json({ error: "invalid JSON" }, { status: 400 });
  }

  const eventId = "id" in event ? (event as { id?: string }).id : undefined;
  if (eventId) {
    if (processedEventIds.has(eventId)) {
      return NextResponse.json({ ok: true, duplicate: true });
    }
    processedEventIds.add(eventId);
  }

  if (event.event === "comment.received") {
    return handleCommentReceived(event as CommentReceivedEvent);
  }

  if (event.event === "message.received") {
    return handleMessageReceived(event as MessageReceivedEvent);
  }

  // Ignoramos otros tipos de evento sin error, por si en el futuro
  // suscribimos más eventos al mismo webhook.
  return NextResponse.json({ ok: true, ignored: true });
}

async function handleCommentReceived(event: CommentReceivedEvent) {
  const { comment, account } = event;

  // Evita responderte a ti mismo si Meta reentrega tus propias respuestas
  // como comentarios nuevos.
  if (comment.author.id === account.id) {
    return NextResponse.json({ ok: true, ownComment: true });
  }

  const rule = matchRule(comment.text, comment.platformPostId);
  if (!rule) {
    return NextResponse.json({ ok: true, matched: false });
  }

  try {
    if (rule.button) {
      // Modo de dos pasos: mandamos el mensaje de apertura con un botón.
      // El mensaje final (rule.button.finalMessage) se envía en
      // handleMessageReceived cuando llega el clic.
      await sendPrivateReply(comment.platformPostId, comment.id, account.id, rule.dm, [
        { type: "postback", title: rule.button.title, payload: ruleButtonPayload(rule) },
      ]);
    } else {
      await sendPrivateReply(comment.platformPostId, comment.id, account.id, rule.dm);
    }

    if (rule.publicReply) {
      await replyToComment(
        comment.postId ?? comment.platformPostId,
        comment.id,
        account.id,
        rule.publicReply
      );
    }
  } catch (err) {
    console.error("Error enviando DM vía Zernio:", err);
    return NextResponse.json({ error: "failed to send DM" }, { status: 502 });
  }

  return NextResponse.json({ ok: true, matched: true, keyword: rule.keyword });
}

async function handleMessageReceived(event: MessageReceivedEvent) {
  const { message, conversation, account, metadata } = event;

  // Solo nos interesan los clics de botón (postback). Los mensajes de texto
  // normales no disparan nada, para no interferir con conversaciones reales.
  const payload = metadata?.postbackPayload;
  if (!payload || message.direction !== "incoming") {
    return NextResponse.json({ ok: true, ignored: true });
  }

  const rule = matchButtonPayload(payload);
  if (!rule?.button) {
    return NextResponse.json({ ok: true, matched: false });
  }

  try {
    await sendMessage(conversation.id, account.id, rule.button.finalMessage);
  } catch (err) {
    console.error("Error enviando mensaje final vía Zernio:", err);
    return NextResponse.json({ error: "failed to send follow-up" }, { status: 502 });
  }

  return NextResponse.json({ ok: true, matched: true, keyword: rule.keyword });
}
