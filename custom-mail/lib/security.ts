import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextRequest } from "next/server";
const secret = () => process.env.SESSION_SECRET || "";
export function safeEqual(a: string, b: string) { const aa = Buffer.from(a); const bb = Buffer.from(b); return aa.length === bb.length && timingSafeEqual(aa, bb); }
export function createSession() { if (secret().length < 32) throw new Error("SESSION_SECRET must be at least 32 characters."); const payload = Buffer.from(`${process.env.ADMIN_EMAIL}:${Date.now() + 7 * 86400000}`).toString("base64url"); return `${payload}.${createHmac("sha256", secret()).update(payload).digest("base64url")}`; }
export function isSignedIn(req: NextRequest) {
  const sso = req.cookies.get("seraai_mail_session")?.value ?? "";
  const ssoParts = sso.split(".");\n  const ssoSignature = ssoParts.pop() ?? "";\n  const ssoPayload = ssoParts.join(".");
  const ssoSecret = process.env.EMAIL_SSO_SECRET || "";
  if (ssoPayload && ssoSignature && ssoSecret.length >= 32) {
    const expectedSso = createHmac("sha256", ssoSecret).update(ssoPayload).digest("hex");
    const match = /^v1\.(\d{10})$/.exec(ssoPayload);
    if (match && Number(match[1]) > Math.floor(Date.now()/1000) && Number(match[1]) <= Math.floor(Date.now()/1000)+43260 && safeEqual(ssoSignature, expectedSso)) return true;
  }
  const token = req.cookies.get("seraai_session")?.value ?? ""; const [payload, signature] = token.split("."); if (!payload || !signature || !secret()) return false; const expected = createHmac("sha256", secret()).update(payload).digest("base64url"); if (!safeEqual(signature, expected)) return false; try { const [email, expiry] = Buffer.from(payload, "base64url").toString().split(":"); return email?.toLowerCase() === process.env.ADMIN_EMAIL?.toLowerCase() && Number(expiry) > Date.now(); } catch { return false; } }
