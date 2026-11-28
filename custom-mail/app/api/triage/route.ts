import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { gmailFetch, type GmailMessage } from "@/lib/gmail";
import { getTrustedSenders, ensureLabel } from "@/lib/store";
import { classify } from "@/lib/triage";

export async function POST(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { ids, mode } = await req.json().catch(() => ({}));
  if (mode !== "apply" || !Array.isArray(ids) || ids.length > 25 || ids.some((id: unknown) => typeof id !== "string")) return NextResponse.json({ error: "Choose up to 25 messages and confirm Apply." }, { status: 400 });
  const trusted = await getTrustedSenders();
  const labelId = await ensureLabel("Seraai/Marketing");
  const results: { id: string; archived: boolean; reason?: string }[] = [];
  for (const id of ids) {
    const msg = await gmailFetch<GmailMessage>(`/messages/${encodeURIComponent(id)}`, { format: "metadata", metadataHeaders: ["From", "List-Unsubscribe", "Precedence"] });
    const decision = classify(msg, trusted.some(e => (msg.payload?.headers ?? []).some(h => h.name.toLowerCase() === "from" && h.value.toLowerCase().includes(e))));
    if (decision !== "marketing") { results.push({ id, archived: false, reason: "Protected: not confidently identified as marketing." }); continue; }
    await gmailFetch(`/messages/${encodeURIComponent(id)}/modify`, undefined, { method: "POST", body: JSON.stringify({ addLabelIds: [labelId], removeLabelIds: ["INBOX"] }) });
    results.push({ id, archived: true });
  }
  return NextResponse.json({ results });
}
