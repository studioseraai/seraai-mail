import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { gmailFetch, getHeader, type GmailMessage } from "@/lib/gmail";
import { getTrustedSenders } from "@/lib/store";
import { classify } from "@/lib/triage";
import { categoryFor } from "@/lib/replies";

export async function GET(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  try {
    const list = await gmailFetch<{ messages?: { id: string }[] }>("/messages", { q: 'in:inbox newer_than:30d {-in:sent subject:"Website enquiry"}', maxResults: "40" });
    const messages = await Promise.all((list.messages ?? []).map(({ id }) => gmailFetch<GmailMessage>(`/messages/${encodeURIComponent(id)}`, { format: "metadata", metadataHeaders: ["From", "To", "Subject", "Date", "List-Unsubscribe", "Precedence"] })));
    const trusted = await getTrustedSenders();
    const rows = messages.map((m) => {
      const from = getHeader(m, "From"); const email = from.match(/<([^>]+)>/)?.[1]?.toLowerCase() ?? from.toLowerCase();
      const subject = getHeader(m, "Subject") || "(no subject)";
      return { id: m.id, threadId: m.threadId, from, email, subject, date: getHeader(m, "Date"), snippet: m.snippet ?? "", unread: m.labelIds?.includes("UNREAD") ?? false, decision: classify(m, trusted.includes(email)), category: categoryFor(subject, m.snippet ?? "") };
    });
    return NextResponse.json({ messages: rows });
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Could not load Gmail." }, { status: 502 }); }
}
