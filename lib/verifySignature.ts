import { createHmac, timingSafeEqual } from "crypto";

/**
 * Verifica la firma HMAC-SHA256 que Zernio envía en el header
 * `X-Zernio-Signature` para confirmar que el webhook realmente viene de ellos.
 *
 * Ajusta el esquema exacto (prefijo "sha256=", encoding, etc.) según lo que
 * confirmes en https://docs.zernio.com al registrar el webhook.
 */
export function verifyZernioSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string
): boolean {
  if (!signatureHeader) return false;

  const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
  const received = signatureHeader.replace(/^sha256=/, "");

  const expectedBuf = Buffer.from(expected, "utf8");
  const receivedBuf = Buffer.from(received, "utf8");

  if (expectedBuf.length !== receivedBuf.length) return false;
  return timingSafeEqual(expectedBuf, receivedBuf);
}
