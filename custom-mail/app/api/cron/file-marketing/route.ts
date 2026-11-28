import { NextRequest, NextResponse } from "next/server";
import { automationEnabled, ensureLabel, getTrustedSenders } from "@/lib/store";
import { gmailFetch, getHeader, type GmailMessage } from "@/lib/gmail";
import { classify } from "@/lib/triage";

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  if (!(await automationEnabled())) return NextResponse.json({ ok: true, skipped: "Automation is paused." });
  try {
    const trusted = await getTrustedSenders();
    const labelId = await ensureLabel("Seraai/Marketing");
    const list = await gmailFetch<{ messages?: { id: string }[] }>("/messages", { q: "in:inbox newer_than:2d category:promotions", maxResults: "100" });
    let archived = 0; let protectedCount = 0;
    for (const { id } of list.messages ?? []) {
      const msg = await gmailFetch<GmailMessage>(`/messages/${encodeURIComponent(id)}`, { format: "metadata", metadataHeaders: ["From", "Subject", "List-Unsubscribe", "Precedence"] });
      const from = getHeader(msg, "From").toLowerCase();
      const isTrusted = trusted.some(email => from.includes(email));
      if (classify(msg, isTrusted) !== "marketing") { protectedCount++; continue; }
      await gmailFetch(`/messages/${encodeURIComponent(id)}/modify`, undefined, { method: "POST", body: JSON.stringify({ addLabelIds: [labelId], removeLabelIds: ["INBOX"] }) });
      archived++;
    }
    return NextResponse.json({ ok: true, scanned: (list.messages ?? []).length, archived, protected: protectedCount });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Scheduled triage failed." }, { status: 502 }); }
}
