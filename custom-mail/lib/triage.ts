import { getHeader, type GmailMessage } from "@/lib/gmail";
export type Decision = "keep" | "marketing";
const BUSINESS = /\b(artwork|painting|artist|gallery|studio seraai|exhibition|purchase|order|invoice|quotation|quote|appointment|meeting|commission|client|customer|delivery|payment|sold|available)\b/i;
const PROTECT = /\b(security|login|logged in|sign[ -]?in|verification|one[- ]time code|password reset|account data|you shared some google account data|receipt|invoice|billing|payment|subscription|trial|renewal|new card|pull request|github|vercel|deployment|build (?:failed|error)|preview failed|production deployment|workflow|incident|outage)\b/i;
const MARKETING = /\b(unsubscribe|newsletter|weekly digest|sale|discount|offer|promo|promotion|marketing|new arrivals|limited time|shop now|product update|webinar|notification|black friday|savings|deal|coupon|clearance|cashback|save)\b/i;
export function classify(msg: GmailMessage, trusted = false): Decision {
  if (trusted || msg.labelIds?.some(l => ["CATEGORY_PERSONAL", "CATEGORY_PRIMARY", "SENT", "DRAFT"].includes(l))) return "keep";
  const text = `${getHeader(msg,"From")} ${getHeader(msg,"Subject")} ${msg.snippet ?? ""} ${getHeader(msg,"List-Unsubscribe")} ${getHeader(msg,"Precedence")}`;
  if (PROTECT.test(text) || BUSINESS.test(text)) return "keep";
  const headers = `${getHeader(msg,"List-Unsubscribe")} ${getHeader(msg,"Precedence")}`;
  const strongBulk = Boolean(getHeader(msg,"List-Unsubscribe")) || /bulk|list/i.test(headers);
  const category = msg.labelIds?.includes("CATEGORY_PROMOTIONS") || msg.labelIds?.includes("CATEGORY_UPDATES");
  return (category && MARKETING.test(text)) || (strongBulk && MARKETING.test(text)) ? "marketing" : "keep";
}
