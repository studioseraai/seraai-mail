# Seraai Mail

A clean-room Studio Seraai inbox assistant. It uses Google Gmail API and a private Vercel Blob state store; it does not include Inbox Zero source code.

## Behavior

- Keeps business and client mail visible. `CATEGORY_PERSONAL` / `CATEGORY_PRIMARY`, trusted senders, and messages with business terms are protected.
- Treats marketing as archive candidates only when Gmail marks Promotions/Updates and marketing language is present, or bulk mail has a matching marketing signal.
- Adds `Seraai/Marketing` and removes `INBOX` only after an explicit Apply action.
- Optional daily filing checks recent Gmail Promotions; scheduled filing is off until the owner enables it in the app.
- Never sends messages or creates automatic replies.
- It is a conservative rule-based MVP. Review every proposed archive during the initial rollout.

## Required setup

1. Create a private Vercel Blob store connected to this project; Vercel supplies `BLOB_READ_WRITE_TOKEN`.
2. Create a Google OAuth web client. Add `${APP_URL}/api/auth/google/callback` as an authorized redirect URI. Enable Gmail API and configure the OAuth consent screen.
3. Set `APP_URL` (the SERAAI OS origin), `GOOGLE_REDIRECT_URI` (the existing Seraai Mail OAuth callback URL), `EMAIL_SSO_SECRET` (same random 32+ character secret in SERAAI OS and Seraai Mail), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`. Generate random 32-byte secrets for session, encryption, and cron values. Do not expose secrets with a `NEXT_PUBLIC_` prefix.
4. Run `npm install && npm run dev`, open `http://localhost:3000`, sign in, then connect Gmail.
5. The included Vercel Cron runs daily at 09:00 Pakistan time. Scheduled filing remains paused until switched on from the signed-in app.

All mailbox state is encrypted with AES-256-GCM and stored in a private Blob. The Blob token is server-only. Do not expose it with a `NEXT_PUBLIC_` prefix.

## Reverse-engineering reference

The requested `awesome-reverse-engineer-anything` repository is a directory of tools, not an email system. This implementation follows its clean-room reconstruction idea: build original behavior from observed workflow requirements, with no reused Inbox Zero code or assets.
