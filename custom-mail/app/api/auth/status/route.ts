import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { automationEnabled, getAccount } from "@/lib/store";
export async function GET(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ signedIn: false });
  const account = await getAccount();
  const auto = await automationEnabled();
  return NextResponse.json({ signedIn: true, connected: Boolean(account), email: account?.email ?? process.env.ADMIN_EMAIL, automationEnabled: auto });
}
