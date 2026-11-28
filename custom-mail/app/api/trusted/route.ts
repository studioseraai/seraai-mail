import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { addTrustedSender, getTrustedSenders } from "@/lib/store";
export async function GET(req: NextRequest) { if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 }); return NextResponse.json({ senders: await getTrustedSenders() }); }
export async function POST(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const email = String((await req.json().catch(() => ({}))).email ?? "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid sender email." }, { status: 400 });
  await addTrustedSender(email); return NextResponse.json({ ok: true });
}
