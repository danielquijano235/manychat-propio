# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## What this is

A "comment → DM" automation for Instagram: when someone comments a keyword on an Instagram
post, they automatically receive a DM. All the keyword/message logic lives in this repo
(`lib/keywords.ts`); [Zernio](https://zernio.com) is the third-party service that delivers
the `comment.received` / `message.received` webhook events and executes the actual DM send
via Meta's official Graph API.

## Commands

```bash
npm run dev      # start dev server (localhost:3000)
npm run build    # production build
npm run start    # run production build
npm run lint     # eslint
```

There is no test suite. To exercise the webhook locally, simulate a signed event with curl
(see README.md § "3. Correr en local" for the exact HMAC-signing recipe using
`ZERNIO_WEBHOOK_SECRET`).

Required env vars (see `.env.example`): `ZERNIO_API_KEY`, `ZERNIO_WEBHOOK_SECRET`,
`ZERNIO_ACCOUNT_ID`, `ADMIN_TOKEN`. Optional: `ZERNIO_API_BASE_URL` (defaults to
`https://zernio.com/api`).

## Architecture

Single webhook endpoint drives everything: `app/api/zernio/webhook/route.ts`.

```
Instagram comment
      │
      ▼
Zernio → POST /api/zernio/webhook  (event: comment.received)
      │  1. verifyZernioSignature() — HMAC-SHA256 over the raw body (lib/verifySignature.ts)
      │  2. matchRule() — find a keyword rule for this post/comment (lib/keywords.ts)
      │  3. sendPrivateReply() — send the DM via Zernio's API (lib/zernio.ts)
      ▼
(optional) button click → POST /api/zernio/webhook (event: message.received)
      │  matchButtonPayload() → sendMessage() with the rule's finalMessage
```

- **`lib/keywords.ts`** is the actual business logic / config: an array of `KeywordRule`
  (`postId?`, `keyword`, `dm`, `publicReply?`, `button?`). A rule with `postId` always wins
  over a wildcard (global) rule for the same comment. This is the file to edit when adding
  or changing automations — no other file needs to change for that.
- **Two-step button flow**: instead of sending the final content immediately, a rule with
  `button` sends an opening message with a Meta postback button. The click comes back as a
  separate `message.received` event carrying `metadata.postbackPayload`, which
  `ruleButtonPayload`/`matchButtonPayload` (in `lib/keywords.ts`) use to look the rule back up
  and send `button.finalMessage`. This requires the webhook to be subscribed to both
  `comment.received` and `message.received`.
- **`lib/zernio.ts`** is a minimal typed client for the real Zernio API
  (base URL `https://zernio.com/api`, Bearer auth via `ZERNIO_API_KEY`). Endpoints are
  verified against `https://zernio.com/openapi.json` — comments in that file note which
  endpoint backs each function. Don't guess at Zernio API shapes; check that spec or the
  comments before changing request/response handling.
- **Dedup is in-memory only** (`processedEventIds` Set in the webhook route) — best-effort,
  not durable across serverless instance recycling. If stronger duplicate protection is ever
  needed, that requires adding a database (e.g. Supabase), per the README notes.
- **`app/posts`** is an internal, token-gated page (`/posts?key=<ADMIN_TOKEN>`, 404s without
  the correct key) used only to look up a video's `platformPostId` via `listRecentPosts()`
  in `lib/zernio.ts`, so that IDs can be copied into `lib/keywords.ts` rules.
- **`app/page.tsx`** is a static status page; `RULES_PREVIEW` there is hardcoded display
  copy, not sourced from `lib/keywords.ts` — keep it roughly in sync manually if the rules
  change materially.
