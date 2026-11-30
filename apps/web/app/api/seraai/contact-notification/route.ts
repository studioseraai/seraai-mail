import { createHash, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import prisma from "@/utils/prisma";
import { getGmailClientForEmail } from "@/utils/email-account-client";
import { sendEmailWithPlainText } from "@/utils/gmail/mail";
import { createScopedLogger } from "@/utils/logger";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const mailbox = "studioseraai@gmail.com";
const logger = createScopedLogger("website-inquiry");
const digest = (value: string) => createHash("sha256").update(value).digest();
const inquiry = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(254).regex(/^[^\s@,;<>]+@[^\s@,;<>]+$/),
  phone: z.string().max(60).optional(),
  message: z.string().trim().min(10).max(4000),
  subject: z.enum(["General inquiry", "Private viewing", "Artwork inquiry", "Collaboration", "Other"]).optional(),
  preferred_date: z.string().max(10).optional(),
  artwork_id: z.union([z.string().max(30), z.number().int()]).optional(),
  consent: z.literal(true),
});

export async function POST(request: Request) {
  const secret = process.env.SERAAI_CONTACT_MAIL_SECRET;
  const supplied = request.headers.get("authorization") || "";
  if (!secret || !timingSafeEqual(digest(supplied), digest("Bearer " + secret))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const raw = await request.text();
    if (Buffer.byteLength(raw) > 24000) {
      return Response.json({ error: "Request too large" }, { status: 413 });
    }
    const parsed = inquiry.safeParse(JSON.parse(raw));
    if (!parsed.success) return Response.json({ error: "Invalid inquiry" }, { status: 400 });
    const data = parsed.data;
    const account = await prisma.emailAccount.findUnique({
      where: { email: mailbox },
      select: { id: true },
    });
    if (!account) return Response.json({ error: "Gallery mailbox unavailable" }, { status: 503 });
    const gmail = await getGmailClientForEmail({ emailAccountId: account.id, logger });
    const messageText = [
      "New enquiry from studioseraai.com",
      "",
      "Name: " + data.name,
      "Email: " + data.email,
      ...(data.phone ? ["Phone: " + data.phone] : []),
      "Subject: " + (data.subject || "Website enquiry"),
      ...(data.preferred_date ? ["Preferred viewing date: " + data.preferred_date] : []),
      ...(data.artwork_id ? ["Artwork ID: " + data.artwork_id] : []),
      "",
      "Message:",
      data.message,
      "",
      "Reply to this email to contact the visitor directly.",
    ].join("\n");
    await sendEmailWithPlainText(gmail, {
      to: mailbox,
      from: mailbox,
      replyTo: data.email,
      subject: "[Website enquiry] " + (data.subject || "New message"),
      messageText,
    });
    return Response.json({ ok: true });
  } catch {
    logger.warn("Website enquiry notification could not be sent");
    return Response.json({ error: "Notification unavailable" }, { status: 503 });
  }
}
