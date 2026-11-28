import { NextRequest, NextResponse } from "next/server";
import { createSession, safeEqual } from "@/lib/security";

export async function POST(req: NextRequest) {
  const { password } = await req.json().catch(() => ({}));
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !safeEqual(String(password ?? ""), expected)) return NextResponse.json({ error: "Password did not match." }, { status: 401 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set("seraai_session", createSession(), { httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7 });
  return res;
}
