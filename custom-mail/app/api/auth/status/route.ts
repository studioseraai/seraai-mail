import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { autoReplyEnabled, automationEnabled, getAccount, getAutomationSummary } from "@/lib/store";
export async function GET(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ signedIn: false });
  const account = await getAccount();
  const auto = await automationEnabled();
  const canAutoReply = Boolean(account?.authorized_scopes?.includes("https://www.googleapis.com/auth/gmail.send"));
  return NextResponse.json({ signedIn: true, connected: Boolean(account), email: account?.email ?? process.env.ADMIN_EMAIL, automationEnabled: auto, autoReplyEnabled: await autoReplyEnabled(), canAutoReply, lastRun: await getAutomationSummary() });
}
