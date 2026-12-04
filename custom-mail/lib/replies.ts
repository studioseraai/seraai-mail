import type { GmailMessage } from "@/lib/gmail";
import { getHeader, getPlainBody } from "@/lib/gmail";

export type MailCategory =
  | "Gallery visit"
  | "Gallery hours"
  | "Artwork information"
  | "Artwork availability / price"
  | "Purchase inquiry"
  | "Shipping / delivery"
  | "Commission inquiry"
  | "Artist submission"
  | "Event / exhibition"
  | "Press / collaboration"
  | "Certificate / authenticity"
  | "Artwork care / framing"
  | "Client conversation"
  | "Marketing"
  | "Operations";

export type SuggestedReply = { category: MailCategory; body: string };

const SIGNOFF = "Warm regards,\nStudio Seraai\nA Gallery Where Walls Breathe Art.";
const ADDRESS = "40-C, Lane 4, Shahbaz Commercial Area, DHA Phase 6, Karachi 75500, Pakistan";
const PHONE = "+92 300 1737224";
const MAPS = "https://www.google.com/maps/dir//STUDIO+SERAAI,+40-C+Ln+4,+D.H.A+Phase+6+Shahbaz+Commercial+Area+Phase+6+Defence+Housing+Authority,+Karachi,+75500,+Pakistan/@24.7983206,67.0583741,15z/data=!4m8!4m7!1m0!1m5!1m1!1s0x3eb33da1aaaacf9b:0x12a54f333f504e5a!2m2!1d67.0490463!2d24.7946244?entry=ttu&g_ep=EgoyMDI2MTIwMi4wIKXMDSoASAFQAw%3D%3D";
const VISIT_DETAILS = `Our gallery is located at ${ADDRESS}.\nGoogle Maps: ${MAPS}\nPhone/WhatsApp: ${PHONE}\nOpening hours: Monday–Saturday, 11 AM–8 PM (Pakistan Standard Time). We are closed on Sundays.\nVisits are by prior appointment only. Please share your preferred date and time, and our team will confirm availability.`;
const ARTWORK_REFERENCE = "Please share the artwork title, artist name, inventory reference, or a link/photo of the piece.";

function messageText(subject: string, body: string) {
  return `${subject}\n${body}`.toLowerCase();
}

export function categoryFor(subject: string, snippet: string): MailCategory {
  const text = messageText(subject, snippet);
  if (/\b(unsubscribe|newsletter|weekly digest|discount|promo(?:tion)?|black friday|limited time|shop now|marketing)\b/.test(text)) return "Marketing";
  if (/\b(invoice|receipt|refund|chargeback|security alert|verification code|sign.?in|password reset|deployment|server alert|failed payment)\b/.test(text)) return "Operations";
  if (/\b(portfolio|artist submission|exhibition submission|show proposal|represent(?:ation)?)\b/.test(text)) return "Artist submission";
  if (/\b(press|media inquiry|interview|partnership|collaborat(?:e|ion)|sponsorship)\b/.test(text)) return "Press / collaboration";
  if (/\b(certificate of authenticity|authenticity|certificate|provenance|coa)\b/.test(text)) return "Certificate / authenticity";
  if (/\b(fram(?:e|ing|ed)|care instructions|clean(?:ing)?|preserv(?:e|ation)|hang(?:ing)?)\b/.test(text)) return "Artwork care / framing";
  if (/\b(deliver(?:y|ies)?|ship(?:ping)?|courier|dispatch|send it to|send to)\b/.test(text)) return "Shipping / delivery";
  if (/\b(commission(?:s|ed)?|custom (?:art|artwork|painting)|made to order)\b/.test(text)) return "Commission inquiry";
  if (/\b(opening hours|gallery hours|business hours|when are you open|open today|opening time|what time do you open)\b/.test(text)) return "Gallery hours";
  if (/\b(address|location|located|directions|where are you|where is (?:the|your) gallery|visit(?:ing)? (?:the )?gallery|come by|come visit)\b/.test(text)) return "Gallery visit";
  if (/\b(rsvp|event|exhibition|opening reception|show dates|vernissage)\b/.test(text)) return "Event / exhibition";
  if (/\b(reserve|reservation|purchase|buy(?:ing)?|place an order|order this|how can i pay|payment methods)\b/.test(text)) return "Purchase inquiry";
  if (/\b(price|pricing|how much|cost|available|availability|still for sale|in stock)\b/.test(text)) return "Artwork availability / price";
  if (/\b(medium|dimensions|size|materials|artwork details|painting details|what is it made of)\b/.test(text)) return "Artwork information";
  return "Client conversation";
}

function replyBody(message: string) {
  return `${message}\n\n${SIGNOFF}`;
}

function replyFor(category: MailCategory): SuggestedReply | null {
  switch (category) {
    case "Gallery visit":
      return { category, body: replyBody(`Hello,\n\nThank you for your interest in visiting Studio Seraai. We would be delighted to welcome you.\n\n${VISIT_DETAILS}`) };
    case "Gallery hours":
      return { category, body: replyBody(`Hello,\n\nThank you for planning a visit to Studio Seraai.\n\n${VISIT_DETAILS}`) };
    case "Artwork information":
      return { category, body: replyBody(`Hello,\n\nThank you for your interest in the collection. ${ARTWORK_REFERENCE} Our team will share the confirmed details, such as medium and dimensions, for that specific work.`) };
    case "Artwork availability / price":
      return { category, body: replyBody(`Hello,\n\nThank you for your interest in a Studio Seraai artwork. ${ARTWORK_REFERENCE} Our team will confirm its current availability and price.`) };
    case "Purchase inquiry":
      return { category, body: replyBody(`Hello,\n\nThank you for considering a work from Studio Seraai. ${ARTWORK_REFERENCE} Our team will confirm availability and guide you through the current purchase and payment options. No reservation is made until the gallery confirms it.`) };
    case "Shipping / delivery":
      return { category, body: replyBody(`Hello,\n\nThank you for your inquiry. Please share the artwork you are interested in and the city or postal code for delivery. Our team will check the available packing and delivery options and confirm the cost and timing.`) };
    case "Commission inquiry":
      return { category, body: replyBody(`Hello,\n\nThank you for sharing your commission idea. Please tell us a little about the subject, preferred size or medium, your timeline, and budget range. Our team will review the request and let you know whether it can be accommodated.`) };
    case "Artist submission":
      return { category, body: replyBody(`Hello,\n\nThank you for reaching out to Studio Seraai and for your interest in exhibiting with us. Please send a portfolio link, a short introduction to your practice, and your website or social profile if available. Our team will review your submission and follow up.`) };
    case "Event / exhibition":
      return { category, body: replyBody(`Hello,\n\nThank you for your interest in Studio Seraai's exhibitions and events. Please let us know which event you mean and the date you are considering. Our team will confirm the latest schedule, visitor arrangements, and any RSVP details.`) };
    case "Press / collaboration":
      return { category, body: replyBody(`Hello,\n\nThank you for considering Studio Seraai. Please share a short outline of the publication, project, or collaboration, along with your timeline and contact details. Our team will review it and get back to you.`) };
    case "Certificate / authenticity":
      return { category, body: replyBody(`Hello,\n\nThank you for getting in touch. Please share the artwork title, artist name, or inventory reference, and a photo if convenient. Our team will check the gallery records and confirm what documentation is available for that work.`) };
    case "Artwork care / framing":
      return { category, body: replyBody(`Hello,\n\nThank you for asking. Care and framing can depend on the specific work and its materials. Please share the artwork title or a clear photo, and our team will provide guidance appropriate to that piece.`) };
    default:
      return null;
  }
}

export function suggestedReply(msg: GmailMessage): SuggestedReply {
  const subject = getHeader(msg, "Subject");
  const body = getPlainBody(msg).slice(0, 6000);
  const category = categoryFor(subject, body);
  return replyFor(category) ?? {
    category,
    body: replyBody("Hello,\n\nThank you for contacting Studio Seraai. We have received your message, and our gallery team will review it and get back to you.")
  };
}

/** Sends only a tailored response for a clear gallery inquiry; uncertain and operational mail stays with the team. */
export function automaticReply(msg: GmailMessage): SuggestedReply | null {
  const subject = getHeader(msg, "Subject");
  const body = getPlainBody(msg).slice(0, 6000);
  const category = categoryFor(subject, body);
  return replyFor(category);
}
