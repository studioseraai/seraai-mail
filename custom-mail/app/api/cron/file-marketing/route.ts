import { get, put } from "@vercel/blob";
import { NextRequest, NextResponse } from "next/server";
import { autoReplyEnabled, automationEnabled, ensureLabel, getAccount, getTrustedSenders, hasAutoReplied, markAutoReplied, recordAutomationRun } from "@/lib/store";
import { gmailFetch, getHeader, type GmailMessage } from "@/lib/gmail";
import { classify } from "@/lib/triage";
import { automaticReply } from "@/lib/replies";

function replyAddress(from: string) {
  const address = from.match(/<([^>]+)>/)?.[1] ?? from;
  return address.trim().replace(/[\r\n<>]/g, "");
}

function safeToReply(msg: GmailMessage, email: string, trusted: string[]) {
  const from = getHeader(msg, "From");
  const sender = replyAddress(from).toLowerCase();
  const autoSubmitted = getHeader(msg, "Auto-Submitted").toLowerCase();
  const precedence = getHeader(msg, "Precedence").toLowerCase();
  if (!sender || sender === email || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(sender)) return false;
  if (trusted.includes(sender) || /no-?reply|do-?not-?reply|mailer-daemon|postmaster/.test(sender)) return false;
  if (["SENT", "DRAFT", "SPAM", "TRASH"].some(label => msg.labelIds?.includes(label))) return false;
  if (!msg.labelIds?.includes("UNREAD")) return false;
  if (autoSubmitted && autoSubmitted !== "no") return false;
  if (/bulk|list|junk/.test(precedence) || getHeader(msg, "List-Id") || getHeader(msg, "List-Unsubscribe")) return false;
  return true;
}

function buildRawReply(msg: GmailMessage, to: string, body: string) {
  const subject = getHeader(msg, "Subject").replace(/[\r\n]+/g, " ").trim();
  const replySubject = /^re:/i.test(subject) ? subject : `Re: ${subject || "Your message to Studio Seraai"}`;
  const encodedSubject = `=?UTF-8?B?${Buffer.from(replySubject, "utf8").toString("base64")}?=`;
  const messageId = getHeader(msg, "Message-ID").replace(/[\r\n]+/g, " ").trim();
  const references = getHeader(msg, "References").replace(/[\r\n]+/g, " ").trim();
  const headers = [
    `To: ${to}`,
    `Subject: ${encodedSubject}`,
    ...(messageId ? [`In-Reply-To: ${messageId}`, `References: ${references ? `${references} ` : ""}${messageId}`] : []),
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    body,
  ].join("\r\n");
  return Buffer.from(headers, "utf8").toString("base64url");
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return NextResponse.json({ error: "Unauthorized." }, { status: 401 });

  const fileEnabled = await automationEnabled();
  const replyEnabled = await autoReplyEnabled();
  if (!fileEnabled && !replyEnabled) return NextResponse.json({ ok: true, skipped: "Email automation is paused." });

  try {
    const account = await getAccount();
    if (!account) return NextResponse.json({ ok: true, skipped: "Gmail is disconnected." });
    const canSend = account.authorized_scopes.includes("https://www.googleapis.com/auth/gmail.send");
    const trusted = await getTrustedSenders();
    const list = await gmailFetch<{ messages?: { id: string }[] }>("/messages", { q: "in:inbox newer_than:1d -from:me", maxResults: "50" });
    let filed = 0;
    let replied = 0;
    let skipped = 0;
    const candidates = list.messages ?? [];
    const marketingLabel = fileEnabled ? await ensureLabel("Seraai/Marketing") : "";
    const repliedLabel = replyEnabled && canSend ? await ensureLabel("Seraai/Auto Replied") : "";

    for (const { id } of candidates) {
      const msg = await gmailFetch<GmailMessage>(`/messages/${encodeURIComponent(id)}`, { format: fileEnabled || replyEnabled ? "full" : "metadata", metadataHeaders: ["From", "To", "Reply-To", "Subject", "Message-ID", "References", "List-Unsubscribe", "List-Id", "Precedence", "Auto-Submitted", "Date"] });
      const from = getHeader(msg, "From").toLowerCase();
      const trustedSender = trusted.some(email => from.includes(email));

      if (fileEnabled && classify(msg, trustedSender) === "marketing" && !msg.labelIds?.includes(marketingLabel)) {
        await gmailFetch(`/messages/${encodeURIComponent(id)}/modify`, undefined, { method: "POST", body: JSON.stringify({ addLabelIds: [marketingLabel], removeLabelIds: ["INBOX"] }) });
        filed++;
        continue;
      }

      if (!replyEnabled || !canSend || !safeToReply(msg, account.email, trusted)) continue;
      if (msg.labelIds?.includes(repliedLabel) || await hasAutoReplied(id)) continue;
      if (classify(msg, trustedSender) !== "keep") continue;
      const suggestion = automaticReply(msg);
      if (!suggestion) continue;
      const to = replyAddress(getHeader(msg, "Reply-To") || getHeader(msg, "From"));
      if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(to)) { skipped++; continue; }

      // A persistent, private claim prevents concurrent cron runs from sending the same reply.
      // Keep the claim on ambiguous send failure so staff can review rather than risk a duplicate.
      const claimPath = `private/seraai-mail/reply-claims/${encodeURIComponent(id)}.json`;
      try {
        await put(claimPath, JSON.stringify({ claimedAt: new Date().toISOString() }), {
          access: "private", addRandomSuffix: false, allowOverwrite: false, contentType: "application/json",
        });
      } catch (claimError) {
        const existing = await get(claimPath, { access: "private" });
        if (existing?.statusCode === 200) { await existing.stream?.cancel(); skipped++; continue; }
        throw claimError;
      }
      await gmailFetch("/messages/send", undefined, { method: "POST", body: JSON.stringify({ threadId: msg.threadId, raw: buildRawReply(msg, to, suggestion.body) }) });
      await gmailFetch(`/messages/${encodeURIComponent(id)}/modify`, undefined, { method: "POST", body: JSON.stringify({ addLabelIds: [repliedLabel] }) });
      await markAutoReplied(id);
      replied++;
    }

    await recordAutomationRun(filed, replied, skipped);
    return NextResponse.json({ ok: true, scanned: candidates.length, filed, replied, skipped, autoReplyWaitingForPermission: replyEnabled && !canSend });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Scheduled email automation failed." }, { status: 502 });
  }
}
