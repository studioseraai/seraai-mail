# Seraai Mail

A clean-room Studio Seraai inbox assistant. It uses Google Gmail API and a private Vercel Blob state store; it does not include Inbox Zero source code.

## Behavior

- Keeps business and client mail visible. `CATEGORY_PERSONAL` / `CATEGORY_PRIMARY`, trusted senders, and messages with business terms are protected.
- Treats marketing as archive candidates only when Gmail marks Promotions/Updates and marketing language is present, or bulk mail has a matching marketing signal.
- Adds `Seraai/Marketing` and removes `INBOX` only after an explicit Apply action.
- Optional filing checks recent inbox mail every 15 minutes. Only confidently identified marketing messages are labeled and archived; the owner controls the filing switch in SERAAI OS.
- Optional automatic replies cover selected, high-confidence gallery intents: visits and location, hours requests, artwork details, availability and pricing, purchase questions, delivery, commissions, artist submissions, event/exhibition questions, press/collaborations, certificates, and artwork care/framing. Responses ask the team to confirm live or piece-specific details rather than inventing them. Operations mail, bulk mail, trusted senders, and ambiguous conversations are never auto-replied to. Replies remain off until Gmail `gmail.send` access is granted and the owner turns on the control in SERAAI OS.
- The inbox also supports on-demand reply drafts. Drafts are never sent by the draft action.

## Required setup

1. Create a private Vercel Blob store connected to this project; Vercel supplies `BLOB_READ_WRITE_TOKEN`.
2. Create a Google OAuth web client. Add `${APP_URL}/api/auth/google/callback` as an authorized redirect URI. Enable Gmail API and configure the OAuth consent screen. Gmail access requests `gmail.modify` for inbox organization, `gmail.compose` for reply drafts, and `gmail.send` only for the opt-in automatic reply feature.
3. Set `APP_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, `GOOGLE_CLIENT_ID`, and `GOOGLE_CLIENT_SECRET`. Generate random 32-byte secrets for session, encryption, and cron values. Do not expose secrets with a `NEXT_PUBLIC_` prefix.
4. Run `npm install && npm run dev`, open `http://localhost:3000`, sign in, then connect Gmail.
5. The included Vercel Cron checks the inbox every 15 minutes. Filing and automatic replies are controlled separately from the signed-in app. Automatic replies are disabled until the Gmail send grant is present and the owner enables them.

All mailbox state is encrypted with AES-256-GCM and stored in a private Blob. The Blob token is server-only. Do not expose it with a `NEXT_PUBLIC_` prefix.

## Reverse-engineering reference

The requested `awesome-reverse-engineer-anything` repository is a directory of tools, not an email system. This implementation follows its clean-room reconstruction idea: build original behavior from observed workflow requirements, with no reused Inbox Zero code or assets.
