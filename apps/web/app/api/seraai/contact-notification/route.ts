import { createHash, timingSafeEqual } from "node:crypto";
import type { Attachment } from "nodemailer/lib/mailer";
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
  subject: z.enum(["General inquiry", "Private viewing", "Artwork inquiry", "Collaboration", "Artist portfolio", "Other"]).optional(),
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
    const multipart = request.headers.get("content-type")?.startsWith("multipart/form-data");
    let raw: string;
    const attachments: Attachment[] = [];
    if (multipart) {
      if (Number(request.headers.get("content-length") || 0) > 4_000_000)
        return Response.json({error:"Request too large"},{status:413});
      const form = await request.formData();
      raw = String(form.get("inquiry") || "");
      let total = 0;
      const seen = new Set<string>();
      for (const [field, part] of form.entries()) {
        if (field === "inquiry") continue;
        if (!["resume", "portfolio"].includes(field) || seen.has(field) || typeof part === "string")
          return Response.json({error:"Invalid attachment"},{status:400});
        seen.add(field);
        total += part.size;
        if (!part.size || total > 3_500_000)
          return Response.json({error:"Attachments exceed 3.5 MB combined"},{status:413});
        const bytes = Buffer.from(await part.arrayBuffer());
        const type = part.type;
        const valid = (type === "application/pdf" && bytes.subarray(0,5).toString() === "%PDF-")
          || (field === "portfolio" && type === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
          || (field === "portfolio" && type === "image/png" && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
        if (!valid) return Response.json({error:"Use PDF for résumé and PDF, JPG or PNG for portfolio"},{status:400});
        const ext = type === "application/pdf" ? ".pdf" : type === "image/jpeg" ? ".jpg" : ".png";
        const basename = part.name.replace(/\.[^.]*$/, "").replace(/[^\p{L}\p{N} ._-]/gu, "_").slice(0,100);
        attachments.push({filename:field+"-"+(basename || "document")+ext,content:bytes,contentType:type,contentDisposition:"attachment"});
      }
    } else {
      raw = await request.text();
    }
    if (Buffer.byteLength(raw) > 24000) {
      return Response.json({ error: "Request too large" }, { status: 413 });
    }
    const parsed = inquiry.safeParse(JSON.parse(raw));
    if (!parsed.success) return Response.json({ error: "Invalid inquiry" }, { status: 400 });
    const data = parsed.data;
    if (multipart && data.subject !== 'Artist portfolio') return Response.json({error:'Attachments are for artist submissions only'},{status:400});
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
      subject: data.subject === "Artist portfolio" ? "[Artist portfolio] " + data.name : "[Website enquiry] " + (data.subject || "New message"),
      attachments,
      messageText,
    });
    return Response.json({ ok: true });
  } catch {
    logger.warn("Website enquiry notification could not be sent");
    return Response.json({ error: "Notification unavailable" }, { status: 503 });
  }
}
