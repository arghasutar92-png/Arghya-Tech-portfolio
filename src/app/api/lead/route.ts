import { NextResponse } from "next/server";

const PHONE_LINK = "917063684875";
const services = [
  "Landing Page Design & Development",
  "E-commerce & Digital Store Setup",
  "WhatsApp Order Integration",
  "Digital Business Cards",
  "Search Optimization",
  "E-commerce Landing Page, Frontend Pages & Digital Product Pages Setup",
] as const;
const budgets = ["under-10000", "10000-25000", "25000-50000", "50000-100000", "over-100000", "undecided"] as const;
const budgetLabels: Record<(typeof budgets)[number], string> = {
  "under-10000": "Under ₹10,000",
  "10000-25000": "₹10,000–₹25,000",
  "25000-50000": "₹25,000–₹50,000",
  "50000-100000": "₹50,000–₹1,00,000",
  "over-100000": "Above ₹1,00,000",
  undecided: "Not sure yet",
};

type LeadInput = {
  name: string;
  email: string;
  phone: string;
  service: (typeof services)[number];
  budget: (typeof budgets)[number];
  message: string;
};

type Lead = LeadInput & {
  budgetLabel: string;
  leadScore: number;
  status: "Hot" | "Warm" | "Cold";
  submittedAt: string;
};

function isService(value: unknown): value is LeadInput["service"] {
  return typeof value === "string" && services.some((service) => service === value);
}

function isBudget(value: unknown): value is LeadInput["budget"] {
  return typeof value === "string" && budgets.some((budget) => budget === value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function validateLead(value: unknown): LeadInput | null {
  if (!isRecord(value)) return null;

  const name = typeof value.name === "string" ? value.name.trim() : "";
  const email = typeof value.email === "string" ? value.email.trim().toLowerCase() : "";
  const phone = typeof value.phone === "string" ? value.phone.trim() : "";
  const service = value.service;
  const budget = value.budget;
  const message = typeof value.message === "string" ? value.message.trim() : "";
  const phoneDigits = phone.replace(/\D/g, "");

  if (
    name.length < 2 ||
    name.length > 100 ||
    (!email && !phone) ||
    (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
    (phone && (!/^\+?[0-9\s().-]{7,20}$/.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15)) ||
    !isService(service) ||
    !isBudget(budget) ||
    message.length < 20 ||
    message.length > 2000
  ) {
    return null;
  }

  return {
    name,
    email,
    phone,
    service,
    budget,
    message,
  };
}

function scoreLead(lead: LeadInput): Pick<Lead, "leadScore" | "status"> {
  const budgetPoints: Record<LeadInput["budget"], number> = {
    "under-10000": 10,
    "10000-25000": 20,
    "25000-50000": 30,
    "50000-100000": 40,
    "over-100000": 50,
    undecided: 15,
  };
  const detailPoints = lead.message.length >= 250 ? 25 : lead.message.length >= 100 ? 15 : 5;
  const contactPoints = (lead.phone ? 10 : 0) + (lead.email ? 5 : 0);
  const leadScore = budgetPoints[lead.budget] + detailPoints + contactPoints;

  return {
    leadScore,
    status: leadScore >= 60 ? "Hot" : leadScore >= 35 ? "Warm" : "Cold",
  };
}

function createWhatsAppUrl(lead: Lead): string {
  const summary = [
    "New website lead",
    `Lead score: ${lead.leadScore} (${lead.status})`,
    `Name: ${lead.name}`,
    `Email: ${lead.email || "Not provided"}`,
    `Phone: ${lead.phone || "Not provided"}`,
    `Service: ${lead.service}`,
    `Budget: ${lead.budgetLabel}`,
    "Project details:",
    lead.message,
  ].join("\n");

  return `https://wa.me/${PHONE_LINK}?text=${encodeURIComponent(summary)}`;
}

async function postWebhook(url: string, lead: Lead): Promise<string | null> {
  try {
    const parsedUrl = new URL(url);
    if (parsedUrl.protocol !== "https:") return "Webhook URL must use HTTPS";

    const response = await fetch(parsedUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(lead),
      signal: AbortSignal.timeout(8000),
    });

    return response.ok ? null : `Webhook responded with HTTP ${response.status}`;
  } catch {
    return "Webhook request failed or timed out";
  }
}

async function sendTelegramAlert(token: string, chatId: string, lead: Lead): Promise<string | null> {
  const text = [
    `New website lead — ${lead.status} (${lead.leadScore})`,
    `Name: ${lead.name}`,
    `Email: ${lead.email || "Not provided"}`,
    `Phone: ${lead.phone || "Not provided"}`,
    `Service: ${lead.service}`,
    `Budget: ${lead.budgetLabel}`,
    "Project details:",
    lead.message,
  ].join("\n");

  try {
    const response = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chatId, text }),
      signal: AbortSignal.timeout(8000),
    });

    if (!response.ok) return `Telegram responded with HTTP ${response.status}`;
    const result: unknown = await response.json();
    return isRecord(result) && result.ok === true ? null : "Telegram rejected the alert";
  } catch {
    return "Telegram request failed or timed out";
  }
}

async function logLead(lead: Lead): Promise<boolean> {
  const webhookUrl = process.env.GOOGLE_SHEETS_WEBHOOK_URL;
  const telegramToken = process.env.TELEGRAM_BOT_TOKEN;
  const telegramChatId = process.env.TELEGRAM_CHAT_ID;
  const deliveries: Promise<{ destination: string; error: string | null }>[] = [];

  if (webhookUrl) {
    deliveries.push(postWebhook(webhookUrl, lead).then((error) => ({ destination: "Google Sheets webhook", error })));
  }
  if (telegramToken && telegramChatId) {
    deliveries.push(
      sendTelegramAlert(telegramToken, telegramChatId, lead).then((error) => ({ destination: "Telegram", error })),
    );
  }

  if (deliveries.length === 0) {
    console.info("[lead-qualifier] lead captured", JSON.stringify(lead));
    return true;
  }

  const results = await Promise.all(deliveries);
  for (const result of results) {
    if (result.error) {
      console.error(`[lead-qualifier] ${result.destination} delivery failed: ${result.error}`);
    }
  }
  if (results.every((result) => result.error)) {
    console.info("[lead-qualifier] lead captured", JSON.stringify(lead));
    return false;
  }
  return true;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Please submit valid form data." }, { status: 400 });
  }

  const input = validateLead(body);
  if (!input) {
    return NextResponse.json(
      { success: false, error: "Please check your details and provide an email address or phone number." },
      { status: 400 },
    );
  }

  const score = scoreLead(input);
  const lead: Lead = {
    ...input,
    budgetLabel: budgetLabels[input.budget],
    ...score,
    submittedAt: new Date().toISOString(),
  };

  const logged = await logLead(lead);
  if (!logged) {
    return NextResponse.json(
      { success: false, error: "We couldn't save your inquiry just now. Please try again in a moment." },
      { status: 503 },
    );
  }

  return NextResponse.json({
    success: true,
    leadScore: lead.leadScore,
    status: lead.status,
    whatsappUrl: createWhatsAppUrl(lead),
  });
}
