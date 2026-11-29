export type KeywordFlag = {
  id: string;
  category: string;
  summary: string;
  priority: string;
  draftReply: string;
};

const RULES: Array<{ pattern: RegExp; category: string; priority: string }> = [
  { pattern: /\b(cancel+ation|cancelled|canceled)\b/i, category: "cancellation", priority: "high" },
  { pattern: /\b(urgent|asap|immediately)\b/i, category: "urgent", priority: "high" },
  { pattern: /\b(bookings?|reservations?|reserve|booked|check[-\s]?in|check[-\s]?out)\b/i, category: "booking", priority: "high" },
  { pattern: /\b(inquir(?:y|ies)|enquir(?:y|ies)|availability|quote|rates?)\b/i, category: "inquiry", priority: "normal" },
];

/** Flag messages from subject/sender (and optional body) without waiting on AI. */
export function flagFromKeywords(
  messages: Array<{ id: string; from?: string; subject?: string; text?: string }>,
): KeywordFlag[] {
  const out: KeywordFlag[] = [];
  for (const message of messages) {
    const haystack = `${message.subject || ""}\n${message.from || ""}\n${message.text || ""}`;
    for (const rule of RULES) {
      if (!rule.pattern.test(haystack)) continue;
      out.push({
        id: message.id,
        category: rule.category,
        summary: `Flagged from keywords for ${rule.category}: ${String(message.subject || "Email").slice(0, 120)}`,
        priority: rule.priority,
        draftReply: "",
      });
      break;
    }
  }
  return out;
}

export function mergeKeywordFlags<T extends { id: string; category: string; summary: string; priority: string; draftReply?: string }>(
  existing: T[],
  keywords: KeywordFlag[],
): Array<T | KeywordFlag> {
  const byId = new Map<string, T | KeywordFlag>();
  for (const item of keywords) byId.set(item.id, item);
  for (const item of existing) {
    const prior = byId.get(item.id);
    if (!prior) {
      byId.set(item.id, item);
      continue;
    }
    byId.set(item.id, {
      ...prior,
      ...item,
      category: item.category !== "other" ? item.category : prior.category,
      summary: item.summary || prior.summary,
      priority: item.priority === "high" || prior.priority === "high" ? "high" : item.priority || prior.priority,
      draftReply: item.draftReply || prior.draftReply || "",
    });
  }
  return Array.from(byId.values());
}
