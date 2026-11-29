import { NextRequest, NextResponse } from "next/server";
import { isSignedIn } from "@/lib/security";
import { gmailFetch, getHeader, type GmailMessage } from "@/lib/gmail";
import { suggestedReply } from "@/lib/replies";

function replyAddress(from: string) {
  const address = from.match(/<([^>]+)>/)?.[1] ?? from;
  return address.trim().replace(/[\r\n<>]/g, "");
}

export async function POST(req: NextRequest) {
  if (!isSignedIn(req)) return NextResponse.json({ error: "Sign in first." }, { status: 401 });
  const { id } = await req.json().catch(() => ({}));
  if (typeof id !== "string" || !id || id.length > 256) return NextResponse.json({ error: "Choose an email to reply to." }, { status: 400 });
  try {
    const msg = await gmailFetch<GmailMessage>(`/messages/${encodeURIComponent(id)}`, { format: "full" });
    const from = getHeader(msg, "Reply-To") || getHeader(msg, "From");
    const to = replyAddress(from);
    if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)) return NextResponse.json({ error: "This message does not have a valid reply address." }, { status: 400 });
    const subject = getHeader(msg, "Subject").replace(/[\r\n]+/g, " ").trim();
    const messageId = getHeader(msg, "Message-ID").replace(/[\r\n]+/g, " ").trim();
    const references = getHeader(msg, "References").replace(/[\r\n]+/g, " ").trim();
    const suggestion = suggestedReply(msg);
    const headers = [
      `To: ${to}`,
      `Subject: ${/^re:/i.test(subject) ? subject : `Re: ${subject || "Your message to Studio Seraai"}`}`,
      ...(messageId ? [`In-Reply-To: ${messageId}`, `References: ${references ? `${references} ` : ""}${messageId}`] : []),
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      suggestion.body,
    ].join("\r\n");
    const raw = Buffer.from(headers, "utf8").toString("base64url");
    const draft = await gmailFetch<{ id: string }>("/drafts", undefined, { method: "POST", body: JSON.stringify({ message: { threadId: msg.threadId, raw } }) });
    return NextResponse.json({ ok: true, category: suggestion.category, draftId: draft.id, message: "Reply draft saved to Gmail. Review it before sending." });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Could not create reply draft.";
    if (/insufficient|scope|permission|forbidden/i.test(message)) return NextResponse.json({ error: "Gmail needs the new draft permission. Reconnect Gmail and approve the requested access, then try again." }, { status: 403 });
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
