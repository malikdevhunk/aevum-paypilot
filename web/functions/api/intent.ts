import { advise, formatInvoice, parseIntent, stageArgs } from "../../src/lib/assistant";

const MAX_TEXT = 4_000;
const WINDOW_MS = 60_000;
const MAX_HITS = 30;
const ALLOWED_ORIGINS = new Set([
  "https://paypilot-buq.pages.dev",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:8765",
  "http://127.0.0.1:8765",
]);

const hits = new Map<string, { count: number; reset: number }>();

function allowOrigin(request: Request): string {
  const origin = request.headers.get("Origin");
  if (origin && ALLOWED_ORIGINS.has(origin)) return origin;
  return "https://paypilot-buq.pages.dev";
}

function cors(request: Request, extra: Record<string, string> = {}): Record<string, string> {
  return {
    "access-control-allow-origin": allowOrigin(request),
    "access-control-allow-headers": "content-type",
    "access-control-allow-methods": "POST, OPTIONS",
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    vary: "Origin",
    ...extra,
  };
}

function json(request: Request, data: unknown, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data, (_key, value) => (typeof value === "bigint" ? value.toString() : value)), {
    status,
    headers: cors(request, extra),
  });
}

function clientKey(request: Request): string {
  return request.headers.get("CF-Connecting-IP") || request.headers.get("X-Forwarded-For")?.split(",")[0]?.trim() || "unknown";
}

function rateLimit(request: Request): { ok: true } | { ok: false; retryAfter: number } {
  const key = clientKey(request);
  const now = Date.now();
  const current = hits.get(key);
  if (!current || now >= current.reset) {
    hits.set(key, { count: 1, reset: now + WINDOW_MS });
    return { ok: true };
  }
  current.count += 1;
  if (current.count > MAX_HITS) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((current.reset - now) / 1000)) };
  }
  return { ok: true };
}

export const onRequestOptions: PagesFunction = async (context) => {
  return new Response(null, { status: 204, headers: cors(context.request) });
};

export const onRequestPost: PagesFunction = async (context) => {
  const limited = rateLimit(context.request);
  if (!limited.ok) {
    return json(context.request, { ok: false, error: "Too many requests. Try again in a moment." }, 429, {
      "retry-after": String(limited.retryAfter),
    });
  }

  const type = context.request.headers.get("content-type") ?? "";
  if (!type.toLowerCase().includes("application/json")) {
    return json(context.request, { ok: false, error: "Send JSON with a text field." }, 415);
  }

  let text = "";
  try {
    const body = (await context.request.json()) as { text?: unknown };
    if (typeof body.text !== "string") {
      return json(context.request, { ok: false, error: "Send JSON with a text field." }, 400);
    }
    text = body.text;
  } catch {
    return json(context.request, { ok: false, error: "Send JSON with a text field." }, 400);
  }

  if (text.length > MAX_TEXT) {
    return json(context.request, { ok: false, error: `Keep the request under ${MAX_TEXT} characters.` }, 413);
  }

  const parsed = parseIntent(text);
  const advice = advise({
    parsed,
    configured: false,
    now: Math.floor(Date.now() / 1000),
    wallet: "disconnected",
    directoryState: "hidden",
    directory: null,
    session: null,
  });

  return json(context.request, {
    ok: parsed.ok,
    parsed,
    invoiceText: parsed.ok ? formatInvoice(parsed.invoice) : null,
    stageArgs: parsed.ok
      ? stageArgs(parsed.invoice).map((value) => (typeof value === "bigint" ? value.toString() : value))
      : null,
    advice,
    note: "The agent can prepare a stage. It cannot approve, release, or transfer tUSD8.",
  });
};
