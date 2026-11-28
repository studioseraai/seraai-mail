# Seraai Mail

A clean-room Studio Seraai inbox assistant. It uses Google Gmail API and Supabase directly; it does not include Inbox Zero source code.

## Behavior

- Keeps business and client mail visible. `CATEGORY_PERSONAL` / `CATEGORY_PRIMARY`, trusted senders, and messages with business terms are protected.
- Treats marketing as archive candidates only when Gmail marks Promotions/Updates and marketing language is present, or bulk mail has a matching marketing signal.
- Adds `Seraai/Marketing` and removes `INBOX` only after an explicit Apply action.
- Optional daily filing checks recent Gmail Promotions; scheduled filing is off until the owner enables it in the app.
- Never sends messages or creates automatic replies.
- It is a conservative rule-based MVP. Review every proposed archive during the initial rollout.

## Required setup

1. Create a dedicated Supabase project and run `supabase/migration.sql` in its SQL editor.
2. Create a Google OAuth web client. Add `${APP_URL}/api/auth/google/callback` as an authorized redirect URI. Enable Gmail API and configure the OAuth consent screen.
3. Copy `.env.example` to `.env.local`. Generate `SESSION_SECRET` (32+ random characters), a 32-byte hex `TOKEN_ENCRYPTION_KEY`, and a distinct `CRON_SECRET`. Add OAuth and Supabase credentials. Set `ADMIN_EMAIL` to the Studio Seraai Gmail account.
4. Run `npm install && npm run dev`, open `http://localhost:3000`, sign in, then connect Gmail.
5. For Vercel, set the same environment variables and `APP_URL` to the deployed origin. Add that exact callback URL to Google OAuth too.
6. The included Vercel Cron runs daily at 09:00 Pakistan time. Scheduled filing remains paused until switched on from the signed-in app.

Tokens are encrypted with AES-256-GCM before they are stored in Supabase. Supabase service-role credentials are only read by server code. Do not expose them with a `NEXT_PUBLIC_` prefix.

## Reverse-engineering reference

The requested `awesome-reverse-engineer-anything` repository is a directory of tools, not an email system. This implementation follows its clean-room reconstruction idea: build original behavior from observed workflow requirements, with no reused Inbox Zero code or assets.
