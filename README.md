# Automatización comentario → DM (Instagram, vía Zernio)

Tu propia versión "estilo ManyChat": cuando alguien comenta una palabra clave en una
publicación de Instagram, recibe automáticamente un DM. La lógica de qué palabra dispara
qué mensaje es 100% tuya (`lib/keywords.ts`); [Zernio](https://zernio.com) solo entrega el
evento del comentario y ejecuta el envío del DM por la API oficial de Meta.

## Cómo funciona

```
Comentario en Instagram
        │
        ▼
Zernio detecta el comentario y llama a tu webhook (evento comment.received)
        │
        ▼
app/api/zernio/webhook/route.ts
   1. Verifica la firma del webhook
   2. Busca una palabra clave que coincida (lib/keywords.ts)
   3. Si hay match → envía el DM vía la API de Zernio (lib/zernio.ts)
```

## 1. Configurar tu cuenta de Zernio (una vez)

1. Regístrate en https://zernio.com y conecta tu cuenta de **Instagram Business/Creator**
   (debe estar vinculada a una página de Facebook, requisito de Meta).
2. Copia tu **API key** desde Settings.
3. Anota el **Account ID** de tu Instagram conectado (`GET /v1/accounts`).
4. El registro del webhook se hace en el paso 4 de abajo, una vez tengas la URL pública
   de tu app desplegada.

## 2. Variables de entorno

Copia `.env.example` a `.env.local` y completa:

```bash
cp .env.example .env.local
```

| Variable | Descripción |
|---|---|
| `ZERNIO_API_KEY` | API key de tu cuenta Zernio |
| `ZERNIO_WEBHOOK_SECRET` | Secreto que Zernio genera al registrar el webhook (paso 4) |
| `ZERNIO_ACCOUNT_ID` | ID de tu cuenta de Instagram conectada |
| `ADMIN_TOKEN` | Token para acceder a `/posts` (ver sección más abajo) |

## 3. Correr en local

```bash
npm install
npm run dev
```

Abre http://localhost:3000 — deberías ver "Automatización activa" con tus palabras clave.

Para probar el webhook sin publicar nada real, simula un evento con curl. La firma debe ser
un HMAC-SHA256 del body exacto, usando `ZERNIO_WEBHOOK_SECRET` como llave (ver
`lib/verifySignature.ts`):

```bash
# 1. Guarda el payload en un archivo (evita problemas de encoding en la terminal)
cat > payload.json << 'EOF'
{
  "id": "evt-test-1",
  "event": "comment.received",
  "comment": {
    "id": "test-123",
    "postId": "post-1",
    "platformPostId": "179865551700000",
    "platform": "instagram",
    "text": "quiero la guía",
    "author": { "id": "user-456", "username": "alguien" }
  },
  "account": { "id": "tu-account-id" },
  "timestamp": "2026-08-25T00:00:00.000Z"
}
EOF

# 2. Calcula la firma
SIG=$(node -e "
const fs=require('fs'), crypto=require('crypto');
const body=fs.readFileSync('payload.json');
console.log(crypto.createHmac('sha256', process.env.ZERNIO_WEBHOOK_SECRET).update(body).digest('hex'));
")

# 3. Envía la petición
curl -X POST http://localhost:3000/api/zernio/webhook \
  -H "Content-Type: application/json" \
  -H "X-Zernio-Signature: sha256=$SIG" \
  --data-binary @payload.json
```

## 4. Desplegar y conectar el webhook

1. Despliega a Vercel:
   ```bash
   vercel deploy --prod
   ```
2. Copia la URL pública, por ejemplo `https://tu-app.vercel.app`.
3. Registra el webhook llamando a la API de Zernio (`POST /v1/webhooks/settings`),
   suscrito a `comment.received` **y** `message.received` (este último es necesario
   para el flujo de botones, ver más abajo):
   ```bash
   curl -X POST https://zernio.com/api/v1/webhooks/settings \
     -H "Authorization: Bearer $ZERNIO_API_KEY" \
     -H "Content-Type: application/json" \
     -d '{
       "name": "comentario-a-dm",
       "url": "https://tu-app.vercel.app/api/zernio/webhook",
       "events": ["comment.received", "message.received"],
       "secret": "elige-un-secreto-largo-y-aleatorio"
     }'
   ```
   Guarda ese mismo `secret` en `ZERNIO_WEBHOOK_SECRET` (en Vercel: Settings →
   Environment Variables).
4. Comenta la palabra clave en una publicación real y confirma que llega el DM
   (llega como "private reply" del comentario, no como mensaje nuevo suelto).
   Revisa `vercel logs` si algo falla, o usa `POST /v1/webhooks/test` para
   disparar un evento de prueba sin depender de un comentario real.

## Ver el ID de tus videos (`/posts`)

Para poder dirigir una palabra clave a un video específico necesitas su `platformPostId`.
Entra a `https://tu-app.vercel.app/posts?key=<ADMIN_TOKEN>` — verás tus posts recientes de
Instagram con miniatura, descripción y un botón "Copiar ID". Sin el `key` correcto la página
da 404.

Los posts publicados desde la app de Instagram se sincronizan solos a los pocos minutos, no
hace falta hacer nada más para que aparezcan ahí.

## Agregar o cambiar palabras clave

Edita `lib/keywords.ts`:

```ts
export const RULES: KeywordRule[] = [
  // Regla global: aplica en CUALQUIER post
  { keyword: "precio", dm: "Te comparto los precios aquí 👉 https://tu-enlace.com/precios" },

  // Reglas específicas de un video (usa el ID que copiaste en /posts).
  // Puedes poner varias palabras clave para el mismo video:
  { postId: "18035001017646757", keyword: "guía",  dm: "¡Aquí tu guía! 👉 https://tu-enlace.com" },
  { postId: "18035001017646757", keyword: "curso", dm: "Info del curso 👉 https://tu-enlace.com/curso" },

  // La misma palabra puede repetirse en otro video con un mensaje distinto:
  { postId: "OTRO_POST_ID", keyword: "guía", dm: "Guía distinta para este video 👉 ..." },
];
```

- `postId` (opcional): el `platformPostId` del video (cópialo de `/posts`). Si lo omites, la
  regla es global y aplica a cualquier post. Una regla con `postId` siempre gana sobre una
  regla global para ese mismo comentario.
- `keyword`: coincide si el comentario **contiene** ese texto (sin distinguir mayúsculas).
- `dm`: el mensaje exacto que se envía por Instagram Direct (mensaje final en modo simple,
  o mensaje de apertura si la regla tiene `button`).
- `publicReply` (opcional): si lo agregas, además responde el comentario en público.

## Mensaje de apertura + botón (flujo de dos pasos)

En vez de mandar el contenido final de una, puedes mandar primero un mensaje con un botón, y
solo enviar el contenido real cuando la persona haga clic. Es más confiable (el botón se ve
incluso si la persona no te sigue) y confirma que de verdad quiere el contenido:

```ts
{
  postId: "18035001017646757",
  keyword: "skill",
  dm: "¡Hola! 👋 Dale click para ver las 10 skills",   // mensaje de apertura
  button: {
    title: "Ver las 10 skills",     // texto del botón, máx. 20 caracteres
    finalMessage: "¡Aquí están las 10 skills! 🙌 👉 https://tu-enlace.com",
  },
},
```

Esto requiere que el webhook esté suscrito también a `message.received` (ya incluido en el
paso 4). No hace falta nada más de tu parte: el sistema detecta el clic automáticamente y
manda `finalMessage` dentro de la misma conversación.

## Notas

- Meta solo permite mensajes automáticos dentro de sus políticas de mensajería
  (usa la Graph API oficial vía Zernio, no automatización de navegador).
- La deduplicación de comentarios en el webhook es en memoria (best-effort). Si necesitas
  garantías fuertes contra duplicados, agrega una base de datos (ej. Supabase) para
  registrar `commentId`s ya procesados.
