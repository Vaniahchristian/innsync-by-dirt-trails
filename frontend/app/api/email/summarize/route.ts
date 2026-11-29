import { staffSession } from "@/lib/auth/staff";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

type AlertInput = {
  category?: string;
  priority?: string;
  summary?: string;
};

export async function POST(request: Request) {
  if (!await staffSession()) return NextResponse.json({ error: "Staff sign-in required." }, { status: 401 });
  const key = process.env.GEMINI_API_KEY;
  const model = process.env.GEMMA_MODEL || "gemini-3.5-flash-lite";
  if (!key) return NextResponse.json({ error: "AI summary is not configured." }, { status: 503 });
  if (!/^gemini-[a-z0-9.-]+$/.test(model)) return NextResponse.json({ error: "Invalid model." }, { status: 400 });

  const body = await request.json().catch(() => null);
  const alerts: AlertInput[] = Array.isArray(body?.alerts) ? body.alerts.slice(0, 20) : [];
  if (!alerts.length) return NextResponse.json({ error: "No alerts to summarise." }, { status: 400 });

  const lines = alerts.map((item, index) => {
    const category = String(item.category || "other").slice(0, 24);
    const priority = String(item.priority || "normal").slice(0, 12);
    const summary = String(item.summary || "Email").slice(0, 200);
    return `${index + 1}. [${category}/${priority}] ${summary}`;
  });

  const prompt = `You summarise flagged hotel inbox alerts for front-desk staff.
Write 3-6 short bullet points covering what needs attention today.
Group booking requests, inquiries, cancellations, and urgent items.
Do not invent guests, dates, rates, or confirmed reservations.
Return plain text bullets only (use "- " prefixes). No markdown headings.

Alerts:
${lines.join("\n")}`;

  try {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.timeout(60000),
      },
    );
    if (!response.ok) {
      return NextResponse.json({
        error: response.status === 503 ? "AI model temporarily busy. Try again." : `AI model returned ${response.status}.`,
      }, { status: 502 });
    }
    const result = await response.json();
    const summary = String(
      result.candidates?.[0]?.content?.parts?.map((part: { text?: string }) => part.text || "").join("") || "",
    )
      .replace(/^```(?:\w+)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim()
      .slice(0, 2500);

    if (!summary) return NextResponse.json({ error: "AI returned an empty summary." }, { status: 502 });
    return NextResponse.json({ summary });
  } catch (error) {
    return NextResponse.json({
      error: error instanceof Error ? error.message : "Could not summarise alerts.",
    }, { status: 502 });
  }
}
