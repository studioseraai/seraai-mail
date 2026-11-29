import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
export async function GET(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.redirect(new URL("/", req.url));
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return NextResponse.json({ error: "Google OAuth is not configured." }, { status: 503 });
  const state = crypto.randomUUID();
  const callback = `${process.env.APP_URL}/api/auth/google/callback`;
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({ client_id: clientId, redirect_uri: callback, response_type: "code", scope: "openid email https://www.googleapis.com/auth/gmail.modify https://www.googleapis.com/auth/gmail.compose", access_type: "offline", prompt: "consent", state }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("seraai_oauth_state", state, { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/api/auth/google/callback", maxAge: 600 });
  return res;
}
