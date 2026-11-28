import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { getAccount } from "@/lib/store";
export async function GET(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ signedIn: false });
  const account = await getAccount();
  return NextResponse.json({ signedIn: true, connected: Boolean(account), email: account?.email ?? process.env.ADMIN_EMAIL });
}
