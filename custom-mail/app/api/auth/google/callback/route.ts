import { NextRequest, NextResponse } from "next/server";
import { encrypt } from "@/lib/crypto";
import { consumeOAuthState, saveAccount } from "@/lib/store";

export async function GET(req: NextRequest) {
  const state = req.nextUrl.searchParams.get("state");
  if (!state || !(await consumeOAuthState(state))) return NextResponse.json({ error: "OAuth state check failed or expired. Start the connection again." }, { status: 400 });
  const code = req.nextUrl.searchParams.get("code");
  const appUrl = process.env.APP_URL!;
  const returnUrl = new URL("/?view=Email%20Automation&connected=1", appUrl);
  if (!code) return NextResponse.redirect(new URL("/?view=Email%20Automation&error=google_access_denied", appUrl));
  const callback = process.env.GOOGLE_REDIRECT_URI || `${appUrl}/mail/api/auth/google/callback`;
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: callback, grant_type: "authorization_code" }) });
  const tokens = await tokenResponse.json();
  if (!tokenResponse.ok || !tokens.refresh_token) return NextResponse.json({ error: "Google did not return a refresh token. Revoke the app grant and reconnect." }, { status: 400 });
  const profileResponse = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/profile", { headers: { authorization: `Bearer ${tokens.access_token}` } });
  const profile = await profileResponse.json();
  const email = String(profile.emailAddress ?? "").toLowerCase();
  if (!email || email !== process.env.ADMIN_EMAIL?.toLowerCase()) return NextResponse.json({ error: "Connected Gmail does not match the configured Studio Seraai account." }, { status: 403 });
  const authorizedScopes = String(tokens.scope ?? "").split(/\s+/).filter(Boolean);
  await saveAccount(email, encrypt(tokens.refresh_token), authorizedScopes);
  return NextResponse.redirect(returnUrl);
}
