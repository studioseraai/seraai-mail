import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { automationEnabled, setAutomationEnabled } from "@/lib/store";
export async function GET(req: NextRequest) { if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 }); return NextResponse.json({ automationEnabled: await automationEnabled() }); }
export async function POST(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { automationEnabled } = await req.json().catch(() => ({}));
  if (typeof automationEnabled !== "boolean") return NextResponse.json({ error: "Provide an automation setting." }, { status: 400 });
  await setAutomationEnabled(automationEnabled); return NextResponse.json({ automationEnabled });
}
