import { decrypt } from "@/lib/crypto";
import { getAccount } from "@/lib/store";
export type GmailPart = { mimeType?: string; body?: { data?: string }; parts?: GmailPart[] };
export type GmailMessage = { id: string; threadId: string; snippet?: string; labelIds?: string[]; payload?: GmailPart & { headers?: { name: string; value: string }[] } };
export function getHeader(msg: GmailMessage, name: string) { return msg.payload?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? ""; }
export function getPlainBody(msg: GmailMessage): string {
  const visit = (part?: GmailPart): string => {
    if (!part) return "";
    if (part.mimeType === "text/plain" && part.body?.data) {
      try { return Buffer.from(part.body.data.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"); } catch { return ""; }
    }
    return (part.parts ?? []).map(visit).find(Boolean) ?? "";
  };
  return visit(msg.payload) || msg.snippet || "";
}
type CachedToken = { value: string; expiresAt: number };
let cachedToken: CachedToken | null = null;
let pendingToken: Promise<string> | null = null;
async function getAccessToken() {
  if (cachedToken && cachedToken.expiresAt > Date.now() + 60_000) return cachedToken.value;
  if (pendingToken) return pendingToken;
  pendingToken = (async () => {
    const account = await getAccount(); if (!account) throw new Error("Connect the Studio Seraai Gmail account first.");
    const clientId = process.env.GOOGLE_CLIENT_ID; const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) throw new Error("Google OAuth is not configured.");
    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, refresh_token: decrypt(account.refresh_token), grant_type: "refresh_token" }) });
    const token = await tokenResponse.json();
    if (!tokenResponse.ok || !token.access_token) throw new Error("Gmail access expired or was revoked. Reconnect the account.");
    cachedToken = { value: token.access_token, expiresAt: Date.now() + Math.max(60, Number(token.expires_in ?? 3600)) * 1000 };
    return cachedToken.value;
  })();
  try { return await pendingToken; } finally { pendingToken = null; }
}
export async function gmailFetch<T = unknown>(path: string, params?: Record<string,string | string[]>, init: RequestInit = {}): Promise<T> {
  const accessToken = await getAccessToken();
  const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me${path}`);
  if (params) Object.entries(params).forEach(([k,v]) => Array.isArray(v) ? v.forEach(value => url.searchParams.append(k,value)) : url.searchParams.set(k,v));
  const response = await fetch(url, { ...init, headers: { authorization: `Bearer ${accessToken}`, "content-type": "application/json", ...init.headers } });
  const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error?.message ?? `Gmail request failed (${response.status}).`); return body as T;
}
