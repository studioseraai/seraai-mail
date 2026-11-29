import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { autoReplyEnabled, automationEnabled, getAccount, setAutoReplyEnabled, setAutomationEnabled } from "@/lib/store";
export async function GET(req: NextRequest) { if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 }); const account=await getAccount(); return NextResponse.json({ automationEnabled: await automationEnabled(), autoReplyEnabled: await autoReplyEnabled(), canAutoReply: Boolean(account?.authorized_scopes?.includes("https://www.googleapis.com/auth/gmail.send")) }); }
export async function POST(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  if (typeof body.automationEnabled === "boolean") { await setAutomationEnabled(body.automationEnabled); return NextResponse.json({ automationEnabled: body.automationEnabled }); }
  if (typeof body.autoReplyEnabled === "boolean") {
    if (body.autoReplyEnabled) {
      const account = await getAccount();
      if (!account?.authorized_scopes?.includes("https://www.googleapis.com/auth/gmail.send")) return NextResponse.json({ error: "Reconnect Gmail and approve the Gmail send permission before enabling automatic replies." }, { status: 403 });
    }
    await setAutoReplyEnabled(body.autoReplyEnabled); return NextResponse.json({ autoReplyEnabled: body.autoReplyEnabled });
  }
  return NextResponse.json({ error: "Provide a filing or auto-reply setting." }, { status: 400 });
}
