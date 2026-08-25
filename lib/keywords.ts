/**
 * Reglas de automatización: palabra clave del comentario -> DM que se envía.
 *
 * Cómo agregar una nueva regla: agrega un objeto más al arreglo RULES.
 * - `postId` (opcional): el `platformPostId` del video/post de Instagram
 *   (visible en /posts). Si lo omites, la regla aplica a CUALQUIER post
 *   (comodín). Una regla con `postId` siempre tiene prioridad sobre una
 *   regla sin `postId` para el mismo comentario.
 * - `keyword`: se compara sin distinguir mayúsculas/minúsculas, y hace match
 *   si el comentario CONTIENE la palabra en cualquier parte del texto.
 * - `dm`: el texto del DM. Si la regla NO tiene `button`, este es el mensaje
 *   final que recibe la persona de una vez (modo simple, un solo paso).
 * - `publicReply` (opcional): si lo defines, además se responde al comentario
 *   públicamente con ese texto (útil para avisar "revisa tu DM 👀").
 * - `button` (opcional): activa el modo de DOS PASOS. En vez de mandar el
 *   contenido final de una, `dm` se envía como mensaje de apertura CON un
 *   botón; el mensaje final (`button.finalMessage`) solo se manda cuando la
 *   persona hace clic en el botón. Título del botón máx. 20 caracteres
 *   (Meta lo trunca si es más largo).
 *
 * Un mismo post puede tener varias reglas (varias palabras clave), y una
 * misma palabra puede repetirse en distintos posts con distinto mensaje.
 */
export type KeywordRule = {
  postId?: string;
  keyword: string;
  dm: string;
  publicReply?: string;
  button?: {
    title: string;
    finalMessage: string;
  };
};

export const RULES: KeywordRule[] = [
  {
    // Reel "10 skills más usadas de Claude Code" — https://www.instagram.com/p/DcXTFMKoCe1/
    // Flujo de dos pasos: primero un botón, el mensaje final llega al hacer clic.
    postId: "18035001017646757",
    keyword: "skill",
    dm: "¡Hola! 👋 Dale click para ver las 10 skills",
    publicReply: "¡Enviado, revisa tu DM! 📩",
    button: {
      title: "Ver las 10 skills",
      finalMessage: "¡Aquí están las 10 skills! 🙌",
    },
  },
  {
    keyword: "guía",
    dm: "¡Hola! Aquí tienes tu guía 👉 https://tu-enlace.com",
    publicReply: "¡Ya te escribí al DM! 📩",
  },
];

/**
 * Busca la regla que coincide con el comentario, priorizando las reglas
 * específicas de `postId` sobre las reglas globales (sin `postId`).
 * Devuelve `undefined` si ninguna coincide (no se envía nada).
 */
export function matchRule(
  commentText: string,
  platformPostId: string
): KeywordRule | undefined {
  const normalized = commentText.toLowerCase();
  const matches = (rule: KeywordRule) =>
    normalized.includes(rule.keyword.toLowerCase());

  const specific = RULES.find(
    (rule) => rule.postId === platformPostId && matches(rule)
  );
  if (specific) return specific;

  return RULES.find((rule) => !rule.postId && matches(rule));
}

/**
 * Identificador estable del botón de una regla, embebido como `payload` del
 * botón. Cuando el usuario hace clic, Zernio nos devuelve este mismo valor
 * en `metadata.postbackPayload`, y con `matchButtonPayload` encontramos de
 * vuelta la regla para saber qué mensaje final mandar.
 */
export function ruleButtonPayload(rule: KeywordRule): string {
  return `btn:${rule.postId ?? "*"}:${rule.keyword.toLowerCase()}`;
}

export function matchButtonPayload(payload: string): KeywordRule | undefined {
  return RULES.find(
    (rule) => rule.button && ruleButtonPayload(rule) === payload
  );
}
