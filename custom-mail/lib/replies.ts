import type { GmailMessage } from "@/lib/gmail";
import { getHeader, getPlainBody } from "@/lib/gmail";

export type MailCategory = "Gallery visit" | "Artwork inquiry" | "Artist inquiry" | "Client conversation" | "Marketing" | "Operations";
export type SuggestedReply = { category: MailCategory; body: string };

const SIGNOFF = "Warm regards,\nStudio Seraai\nA Gallery Where Walls Breathe Art.";

export function categoryFor(subject: string, snippet: string): MailCategory {
  const text = `${subject} ${snippet}`.toLowerCase();
  if (/unsubscribe|newsletter|discount|sale|offer|promo|black friday|deal/.test(text)) return "Marketing";
  if (/invoice|payment|receipt|security|verification|sign.?in|password|deployment|alert/.test(text)) return "Operations";
  if (/artist|portfolio|represent|exhibition submission|show proposal/.test(text)) return "Artist inquiry";
  if (/visit|visiting|location|address|where are you|opening hours|gallery hours/.test(text)) return "Gallery visit";
  if (/artwork|painting|price|available|purchase|buy|sale inquiry|commission/.test(text)) return "Artwork inquiry";
  return "Client conversation";
}

export function suggestedReply(msg: GmailMessage): SuggestedReply {
  const subject = getHeader(msg, "Subject");
  const body = getPlainBody(msg).slice(0, 6000);
  const text = `${subject}\n${body}`.toLowerCase();
  const category = categoryFor(subject, body);

  if (/\b(address|location|located|where are you|where is (the )?gallery|visit(ing)? the gallery)\b/.test(text)) {
    return { category: "Gallery visit", body: `Thank you for reaching out. Studio Seraai is at Building 12-E, 8th Zamzama Commercial Lane, DHA Phase 5, Karachi, 75500. You can reach the gallery at (021) 3339 1449.\n\nPlease let us know when you would like to visit so our team can help with arrangements.\n\n${SIGNOFF}` };
  }
  if (/\b(hours|opening time|open today|when are you open)\b/.test(text)) {
    return { category: "Gallery visit", body: `Thank you for your interest in visiting Studio Seraai. Please share your preferred date and time, and our gallery team will confirm availability.\n\n${SIGNOFF}` };
  }
  if (/\b(price|pricing|how much|available|availability|purchase|buy|interested in|commission)\b/.test(text)) {
    return { category: "Artwork inquiry", body: `Thank you for your interest in Studio Seraai. Please send us the artwork title, artist name, or a link/photo of the piece you have in mind. Our team will confirm its current availability and price.\n\n${SIGNOFF}` };
  }
  if (/\b(artist|portfolio|represent|exhibition proposal|show proposal)\b/.test(text)) {
    return { category: "Artist inquiry", body: `Thank you for contacting Studio Seraai and for your interest in exhibiting with us. Please share a portfolio link and a short introduction to your work. Our gallery team will review it and follow up.\n\n${SIGNOFF}` };
  }
  return { category, body: `Thank you for reaching out to Studio Seraai. We have received your message, and our gallery team will get back to you as soon as possible.\n\n${SIGNOFF}` };
}

/** Only replies to routine, high-confidence gallery questions are eligible for unattended sending. */
export function automaticReply(msg: GmailMessage): SuggestedReply | null {
  const subject = getHeader(msg, "Subject");
  const body = getPlainBody(msg).slice(0, 6000);
  const text = `${subject}\n${body}`.toLowerCase();
  const category = categoryFor(subject, body);

  if (category === "Gallery visit") {
    if (/\b(address|location|located|where are you|where is (the )?gallery|visit(ing)? the gallery)\b/.test(text)) {
      return { category, body: `Thank you for reaching out. Studio Seraai is at Building 12-E, 8th Zamzama Commercial Lane, DHA Phase 5, Karachi, 75500. You can reach the gallery at (021) 3339 1449.\n\nPlease let us know when you would like to visit so our team can help with arrangements.\n\n${SIGNOFF}` };
    }
    if (/\b(hours|opening time|open today|when are you open)\b/.test(text)) {
      return { category, body: `Thank you for your interest in visiting Studio Seraai. Please share your preferred date and time, and our gallery team will confirm availability.\n\n${SIGNOFF}` };
    }
    return null;
  }

  if (category === "Artwork inquiry" && /\b(price|pricing|how much|available|availability|purchase|buy|interested in|commission)\b/.test(text)) {
    return { category, body: `Thank you for your interest in Studio Seraai. Please send us the artwork title, artist name, or a link/photo of the piece you have in mind. Our team will confirm its current availability and price.\n\n${SIGNOFF}` };
  }

  if (category === "Artist inquiry" && /\b(artist|portfolio|represent|exhibition submission|show proposal)\b/.test(text)) {
    return { category, body: `Thank you for contacting Studio Seraai and for your interest in exhibiting with us. Please share a portfolio link and a short introduction to your work. Our gallery team will review it and follow up.\n\n${SIGNOFF}` };
  }

  return null;
}

