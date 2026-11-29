import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { createOAuthState } from "@/lib/store";
export async function GET(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.redirect(new URL("/", req.url));
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return NextResponse.json({ error: "Google OAuth is not configured." }, { status: 503 });
  const state = crypto.randomUUID();
  const callback = process.env.GOOGLE_REDIRECT_URI || `${process.env.APP_URL}/mail/api/auth/google/callback`;
  await createOAuthState(state, Date.now() + 10 * 60 * 1000);
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: clientId, redirect_uri: callback, response_type: "code", scope: "openid email https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/gmail.compose https://www.googleapis.com/auth/gmail.send", access_type: "offline", prompt: "consent", state }).toString();
  return NextResponse.redirect(url);
}
