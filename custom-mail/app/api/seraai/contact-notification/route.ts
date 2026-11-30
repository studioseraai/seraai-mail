import { createHash, timingSafeEqual } from "node:crypto";
import { gmailFetch } from "@/lib/gmail";
import { getAccount, ensureLabel } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const mailbox = "studioseraai@gmail.com";
const digest = (s: string) => createHash("sha256").update(s).digest();
const subjects = ["General inquiry", "Private viewing", "Artwork inquiry", "Collaboration", "Other"];
export async function POST(req: Request) {
  const secret = process.env.SERAAI_CONTACT_MAIL_SECRET;
  if (!secret || !timingSafeEqual(digest(req.headers.get("authorization") || ""), digest("Bearer " + secret))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const rawBody = await req.text();
    if (Buffer.byteLength(rawBody) > 24000) return Response.json({ error: "Too large" }, { status: 413 });
    const b = JSON.parse(rawBody);
    if (!b || typeof b.name !== "string" || b.name.trim().length < 2 || b.name.length > 120 ||
      typeof b.email !== "string" || b.email.length > 254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(b.email) ||
      typeof b.message !== "string" || b.message.trim().length < 10 || b.message.length > 4000 || b.consent !== true) {
      return Response.json({ error: "Invalid inquiry" }, { status: 400 });
    }
    const account = await getAccount();
    if (!account || account.email.toLowerCase() !== mailbox || !account.authorized_scopes.includes("https://www.googleapis.com/auth/gmail.send")) {
      console.warn("Website enquiry: mailbox or send scope unavailable");
      return Response.json({ error: "Mailbox unavailable" }, { status: 503 });
    }
    const subject = subjects.includes(b.subject) ? b.subject : "New message";
    const body = [
      "New enquiry from studioseraai.com", "", "Name: " + b.name.trim(), "Email: " + b.email,
      ...(typeof b.phone === "string" && b.phone ? ["Phone: " + b.phone.slice(0,60)] : []),
      "Subject: " + subject,
      ...(typeof b.preferred_date === "string" && b.preferred_date ? ["Preferred viewing date: " + b.preferred_date.slice(0,10)] : []),
      ...(b.artwork_id ? ["Artwork ID: " + String(b.artwork_id).slice(0,30)] : []),
      "", "Message:", b.message, "", "Reply to this email to contact the visitor directly.",
    ].join("\r\n");
    const encodedBody = Buffer.from(body, "utf8").toString("base64").match(/.{1,76}/g)?.join("\r\n") || "";
    const raw = Buffer.from([
      "From: " + mailbox, "To: " + mailbox, "Reply-To: " + b.email,
      "Subject: [Website enquiry] " + subject, "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64",
      "", encodedBody
    ].join("\r\n"), "utf8").toString("base64url");
    const sent = await gmailFetch<{id: string}>("/messages/send", undefined, {method: "POST", body: JSON.stringify({raw})});
    if (!sent.id) throw new Error("Missing Gmail message ID");
    try {
      const label = await ensureLabel("Seraai/Website Enquiries");
      await gmailFetch("/messages/" + encodeURIComponent(sent.id) + "/modify", undefined, {method:"POST", body:JSON.stringify({addLabelIds:["INBOX","UNREAD",label]})});
    } catch {
      console.warn("Website enquiry delivered; inbox label could not be applied");
    }
    console.info("Website enquiry delivered to Gmail");
    return Response.json({ok:true});
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    console.error("Website enquiry Gmail failure:", /scope|permission|forbidden/i.test(reason) ? "permission" : /revoked|expired/i.test(reason) ? "authorization" : "provider or storage error");
    return Response.json({error:"Notification unavailable"},{status:503});
  }
}
