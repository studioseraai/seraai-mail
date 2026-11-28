import { decrypt } from "@/lib/crypto";
import { getAccount } from "@/lib/store";
export type GmailMessage = { id: string; threadId: string; snippet?: string; labelIds?: string[]; payload?: { headers?: { name: string; value: string }[] } };
export function getHeader(msg: GmailMessage, name: string) { return msg.payload?.headers?.find(h => h.name.toLowerCase() === name.toLowerCase())?.value ?? ""; }
export async function gmailFetch<T = unknown>(path: string, params?: Record<string,string>, init: RequestInit = {}): Promise<T> {
  const account = await getAccount(); if (!account) throw new Error("Connect the Studio Seraai Gmail account first.");
  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, refresh_token: decrypt(account.refresh_token), grant_type: "refresh_token" }) });
  const token = await tokenResponse.json(); if (!tokenResponse.ok) throw new Error("Gmail access expired. Reconnect the account.");
  const url = new URL(`https://gmail.googleapis.com/gmail/v1/users/me${path}`); if (params) Object.entries(params).forEach(([k,v]) => url.searchParams.set(k,v));
  const response = await fetch(url, { ...init, headers: { authorization: `Bearer ${token.access_token}`, "content-type": "application/json", ...init.headers } });
  const body = await response.json().catch(() => ({})); if (!response.ok) throw new Error(body.error?.message ?? `Gmail request failed (${response.status}).`); return body as T;
}
