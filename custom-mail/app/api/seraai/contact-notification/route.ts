import { createHash, timingSafeEqual, randomUUID } from "node:crypto";
import { gmailFetch } from "@/lib/gmail";
import { getAccount, ensureLabel } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const mailbox = "studioseraai@gmail.com";
const digest = (s: string) => createHash("sha256").update(s).digest();
const subjects = ["General inquiry", "Private viewing", "Artwork inquiry", "Collaboration", "Artist portfolio", "Other"];
export async function POST(req: Request) {
  const secret = process.env.SERAAI_CONTACT_MAIL_SECRET;
  if (!secret || !timingSafeEqual(digest(req.headers.get("authorization") || ""), digest("Bearer " + secret))) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  try {
    const multipart = req.headers.get("content-type")?.startsWith("multipart/form-data");
    let rawBody: string;
    const attachments: { filename: string; type: string; bytes: Buffer }[] = [];
    if (multipart) {
      if (Number(req.headers.get("content-length") || 0) > 4_000_000) return Response.json({ error: "Too large" }, { status: 413 });
      const form = await req.formData();
      const inquiry = form.get("inquiry");
      if (typeof inquiry !== "string" || form.getAll("inquiry").length !== 1) return Response.json({ error: "Invalid inquiry" }, { status: 400 });
      rawBody = inquiry;
      let total = 0;
      const seen = new Set<string>();
      for (const [field, part] of form.entries()) {
        if (field === "inquiry") continue;
        if (!["resume","portfolio"].includes(field) || seen.has(field) || typeof part === "string" || !part.size) return Response.json({ error: "Invalid attachment" }, { status: 400 });
        seen.add(field); total += part.size;
        if (total > 3_500_000) return Response.json({ error: "Attachments exceed 3.5 MB combined" }, { status: 413 });
        const bytes = Buffer.from(await part.arrayBuffer());
        const type = part.type;
        const valid = (type === "application/pdf" && bytes.subarray(0,5).toString() === "%PDF-") ||
          (field === "portfolio" && type === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) ||
          (field === "portfolio" && type === "image/png" && bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
        if (!valid) return Response.json({ error: "Use PDF for CV and PDF, JPG or PNG for portfolio" }, { status: 400 });
        const ext = type === "application/pdf" ? ".pdf" : type === "image/jpeg" ? ".jpg" : ".png";
        const safe = part.name.replace(/\.[^.]*$/, "").replace(/[^a-zA-Z0-9 ._-]/g, "_").slice(0,90);
        attachments.push({ filename: field+"-"+(safe||"document")+ext, type, bytes });
      }
    } else {
      if (!req.headers.get("content-type")?.includes("application/json")) return Response.json({error:"Unsupported request type"},{status:415});
      rawBody = await req.text();
    }
    if (Buffer.byteLength(rawBody) > 24000) return Response.json({ error: "Too large" }, { status: 413 });
    const b = JSON.parse(rawBody);
    if (multipart && b?.subject !== "Artist portfolio") return Response.json({error:"Invalid submission subject"},{status:400});
    if (multipart && !attachments.length && !(typeof b?.message === "string" && /\n\nPortfolio link: https?:\/\//.test(b.message))) return Response.json({error:"Attachment or link required"},{status:400});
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
    const encode = (value: Buffer) => value.toString("base64").match(/.{1,76}/g)?.join("\r\n") || "";
    const subjectHeader = subject === "Artist portfolio" ? "=?UTF-8?B?"+Buffer.from("[Artist portfolio] "+b.name.trim(),"utf8").toString("base64")+"?=" : "[Website enquiry] "+subject;
    const headers = ["From: "+mailbox, "To: "+mailbox, "Reply-To: "+b.email, "Subject: "+subjectHeader, "MIME-Version: 1.0"];
    const textPart = ["Content-Type: text/plain; charset=UTF-8", "Content-Transfer-Encoding: base64", "", encode(Buffer.from(body,"utf8"))];
    let message: string[];
    if(attachments.length){
      const boundary="seraai-"+randomUUID();
      message=[...headers,'Content-Type: multipart/mixed; boundary="'+boundary+'"',"","--"+boundary,...textPart];
      for(const part of attachments)message.push("--"+boundary, 'Content-Type: '+part.type+'; name="'+part.filename+'"','Content-Disposition: attachment; filename="'+part.filename+'"',"Content-Transfer-Encoding: base64","",encode(part.bytes));
      message.push("--"+boundary+"--","");
    }else{
      message=[...headers,...textPart];
    }
    const raw=Buffer.from(message.join("\r\n"),"utf8").toString("base64url");
    const sent = await gmailFetch<{id: string}>("/messages/send", undefined, {method: "POST", body: JSON.stringify({raw})});
    if (!sent.id) throw new Error("Missing Gmail message ID");
    try {
      const label = await ensureLabel("Seraai/Website Enquiries");
      await gmailFetch("/messages/" + encodeURIComponent(sent.id) + "/modify", undefined, {method:"POST", body:JSON.stringify({addLabelIds:["INBOX","UNREAD",label]})});
    } catch {
      console.warn("Website enquiry delivered; inbox label could not be applied");
    }
    console.info("Website enquiry delivered to Gmail", {attachmentCount:attachments.length});
    return Response.json({ok:true,attachmentCount:attachments.length});
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    console.error("Website enquiry Gmail failure:", /scope|permission|forbidden/i.test(reason) ? "permission" : /revoked|expired/i.test(reason) ? "authorization" : "provider or storage error");
    return Response.json({error:"Notification unavailable"},{status:503});
  }
}
