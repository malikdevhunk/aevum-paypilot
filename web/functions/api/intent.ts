import { advise, formatInvoice, parseIntent, stageArgs } from "../../src/lib/assistant";

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data, (_key, value) => (typeof value === "bigint" ? value.toString() : value)), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
    },
  });
}

export const onRequestOptions: PagesFunction = async () => {
  return new Response(null, {
    status: 204,
    headers: {
      "access-control-allow-origin": "*",
      "access-control-allow-headers": "content-type",
      "access-control-allow-methods": "POST, OPTIONS",
    },
  });
};

export const onRequestPost: PagesFunction = async (context) => {
  let text = "";
  try {
    const body = (await context.request.json()) as { text?: unknown };
    text = typeof body.text === "string" ? body.text : "";
  } catch {
    return json({ ok: false, error: "Send JSON with a text field." }, 400);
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

  return json({
    ok: parsed.ok,
    parsed,
    invoiceText: parsed.ok ? formatInvoice(parsed.invoice) : null,
    stageArgs: parsed.ok ? stageArgs(parsed.invoice).map((value) => (typeof value === "bigint" ? value.toString() : value)) : null,
    advice,
    note: "The agent can prepare a stage. It cannot approve, release, or transfer tUSD8.",
  });
};
