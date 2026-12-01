import { getAddress, isAddress, keccak256, toBytes, zeroAddress, type Address, type Hex } from "viem";

export const MAX_NAME_BYTES = 64;
export const MAX_MEMO_BYTES = 96;

export type ModeName = "subscription" | "escrow";

export type Invoice = {
  mode: ModeName;
  payeeName: string;
  payee: Address;
  amount: bigint;
  memo: string;
};

export type ParseResult = { ok: true; invoice: Invoice } | { ok: false; errors: string[] };

export type AdviceLine = { tone: "ok" | "warn" | "block" | "note"; text: string };

export type SessionSnapshot = {
  open: boolean;
  revoked: boolean;
  expiresAt: number;
  cap: bigint;
  perPaymentCap: bigint;
  balance: bigint;
  locked: bigint;
  settled: bigint;
  agent?: string;
};

export type DirectorySnapshot = { active: boolean; name: string };

const SAMPLE_PAYEE = "0x1111111111111111111111111111111111111111";

export const SAMPLE_ESCROW = `PAYPILOT INVOICE
mode: escrow
payee: Northwind Studio
address: ${SAMPLE_PAYEE}
amount: 12.50
memo: Milestone 1 brand film
`;

export const SAMPLE_SUBSCRIPTION = `PAYPILOT INVOICE
mode: subscription
payee: Northwind Studio
address: ${SAMPLE_PAYEE}
amount: 4
memo: November seat
`;

export const SAMPLE_NL_ESCROW =
  `Pay 12.50 tUSD8 to Northwind Studio at ${SAMPLE_PAYEE} for Milestone 1 brand film as escrow`;

export const SAMPLE_NL_SUBSCRIPTION =
  `Send Northwind Studio a 4 tUSD8 subscription at ${SAMPLE_PAYEE} for November seat`;

export function hashName(name: string): Hex {
  return keccak256(toBytes(name));
}

export function withAddress(text: string, address: string): string {
  if (/^address:.*$/m.test(text)) return text.replace(/^address:.*$/m, `address: ${address}`);
  return `${text.trim()}\naddress: ${address}\n`;
}

function byteLength(value: string): number {
  return new TextEncoder().encode(value).length;
}

function hasControl(value: string): boolean {
  return /[\u0000-\u001f]/.test(value);
}

export function parseInvoice(raw: string): ParseResult {
  const errors: string[] = [];
  let mode: string | undefined;
  let payeeName: string | undefined;
  let address: string | undefined;
  let amountRaw: string | undefined;
  let memo: string | undefined;

  for (const line of raw.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z]+)\s*:\s*(.*?)\s*$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim();
    if (key === "mode") mode = value.toLowerCase();
    else if (key === "payee") payeeName = value;
    else if (key === "address") address = value;
    else if (key === "amount") amountRaw = value.replace(/tusd8/gi, "").trim();
    else if (key === "memo") memo = value;
  }

  let parsedMode: ModeName | undefined;
  if (mode !== "escrow" && mode !== "subscription") {
    errors.push("Set mode to escrow or subscription.");
  } else {
    parsedMode = mode;
  }

  if (!payeeName) errors.push("Add a payee name. It must match the directory exactly.");
  else if (hasControl(payeeName) || byteLength(payeeName) > MAX_NAME_BYTES) {
    errors.push("Payee name must be 1 to 64 bytes and contain no control characters.");
  }

  let payee: Address | undefined;
  if (!address || !isAddress(address, { strict: false })) {
    errors.push("Add the payee wallet on the address line.");
  } else if (getAddress(address) === zeroAddress) {
    errors.push("The zero address cannot receive tUSD8.");
  } else {
    payee = getAddress(address);
  }

  let amount: bigint | undefined;
  if (!amountRaw || !/^\d+(\.\d{1,6})?$/.test(amountRaw)) {
    errors.push("Amount must be a tUSD8 number with at most 6 decimal places.");
  } else {
    const [whole, frac = ""] = amountRaw.split(".");
    const value = BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, "0"));
    if (value === 0n) errors.push("Amount must be greater than zero.");
    else if (value >= 2n ** 128n) errors.push("Amount is too large.");
    else amount = value;
  }

  const cleanMemo = memo ?? "";
  if (hasControl(cleanMemo) || byteLength(cleanMemo) > MAX_MEMO_BYTES) {
    errors.push("Memo must be at most 96 bytes and contain no control characters.");
  }

  if (errors.length || !parsedMode || !payeeName || !payee || amount === undefined) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    invoice: { mode: parsedMode, payeeName, payee, amount, memo: cleanMemo },
  };
}

/**
 * Arguments for PayPilot.stage. This module prepares a stage only.
 * It does not encode approve, release, refund, revoke, or withdraw.
 */
export function stageArgs(invoice: Invoice) {
  const mode = invoice.mode === "subscription" ? 0 : 1;
  return [invoice.payee, hashName(invoice.payeeName), invoice.amount, mode, invoice.payeeName, invoice.memo] as const;
}

function money(amount: bigint): string {
  const whole = amount / 1_000_000n;
  const frac = (amount % 1_000_000n).toString().padStart(6, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : whole.toString();
}

export function advise(input: {
  parsed: ParseResult;
  configured: boolean;
  now: number;
  wallet: "disconnected" | "wrong-chain" | "ready";
  directoryState: "hidden" | "loading" | "ready" | "error";
  directory: DirectorySnapshot | null;
  session: SessionSnapshot | null;
}): { canStage: boolean; lines: AdviceLine[] } {
  const lines: AdviceLine[] = [
    {
      tone: "note",
      text: "I can prepare a staged invoice. I cannot transfer tUSD8. Your wallet records the stage, and a separate approval pays or locks.",
    },
  ];

  if (!input.parsed.ok) {
    for (const error of input.parsed.errors) lines.push({ tone: "block", text: error });
    return { canStage: false, lines };
  }

  const invoice = input.parsed.invoice;
  const kind = invoice.mode === "escrow" ? "escrow" : "subscription";
  lines.push({
    tone: "ok",
    text: `Read as a ${kind} of ${money(invoice.amount)} tUSD8 to ${invoice.payeeName}.`,
  });

  if (!input.configured) {
    lines.push({
      tone: "block",
      text: "No PayPilot contracts are configured in this build, so this stays a preview.",
    });
  }

  if (input.wallet === "disconnected") {
    lines.push({ tone: "block", text: "Connect a wallet on Aevum testnet before recording the stage." });
  } else if (input.wallet === "wrong-chain") {
    lines.push({ tone: "block", text: "Switch the wallet to Aevum testnet, chain 44005. Other networks are refused." });
  }

  let nameOk = false;
  if (input.configured && input.directoryState === "loading") {
    lines.push({ tone: "note", text: "Reading the local payee directory…" });
  } else if (input.configured && input.directoryState === "error") {
    lines.push({ tone: "block", text: "Could not read the payee directory from Aevum." });
  } else if (input.configured && input.directoryState === "ready") {
    if (!input.directory?.active) {
      lines.push({
        tone: "block",
        text: "This address has no name in the local directory. The payee registers it from their own wallet.",
      });
    } else if (input.directory.name !== invoice.payeeName) {
      lines.push({
        tone: "block",
        text: `Directory name is "${input.directory.name}". The invoice says "${invoice.payeeName}". They must match exactly.`,
      });
    } else {
      nameOk = true;
      lines.push({ tone: "ok", text: "Directory name matches this address." });
    }
  }

  const session = input.session;
  let sessionOk = false;
  if (!session || !session.open) {
    lines.push({ tone: "block", text: "Open a spend session before staging." });
  } else if (session.revoked) {
    lines.push({ tone: "block", text: "This session is revoked. Staging is stopped." });
  } else if (input.now >= session.expiresAt) {
    lines.push({ tone: "block", text: "This session has expired. Staging is stopped." });
  } else if (invoice.amount > session.perPaymentCap) {
    lines.push({
      tone: "block",
      text: `Per-payment cap is ${money(session.perPaymentCap)} tUSD8. This invoice is ${money(invoice.amount)}.`,
    });
  } else if (session.settled + session.locked + invoice.amount > session.cap) {
    const room = session.cap - session.settled - session.locked;
    lines.push({
      tone: "block",
      text: `Session room left is ${money(room > 0n ? room : 0n)} tUSD8. This invoice does not fit the cap.`,
    });
  } else {
    sessionOk = true;
    lines.push({
      tone: "ok",
      text: `Cap room covers ${money(invoice.amount)} tUSD8. The cap is not reserved until you approve.`,
    });
    if (session.balance < invoice.amount) {
      lines.push({
        tone: "warn",
        text: `Free balance is ${money(session.balance)} tUSD8. You can stage now. Approve will revert until you deposit enough.`,
      });
    } else {
      lines.push({ tone: "ok", text: "Free balance covers the amount." });
    }
  }

  const canStage =
    input.configured &&
    input.wallet === "ready" &&
    nameOk &&
    sessionOk &&
    input.directoryState === "ready";

  if (canStage) {
    lines.push({
      tone: "ok",
      text:
        invoice.mode === "escrow"
          ? "Ready to record the stage. That transaction does not pay the studio. Approve lock, then release, are separate."
          : "Ready to record the stage. That transaction does not pay. Approve and pay is a separate wallet action.",
    });
  }

  return { canStage, lines };
}

export function formatInvoice(invoice: Invoice): string {
  return [
    "PAYPILOT INVOICE",
    `mode: ${invoice.mode}`,
    `payee: ${invoice.payeeName}`,
    `address: ${invoice.payee}`,
    `amount: ${money(invoice.amount)}`,
    `memo: ${invoice.memo}`,
    "",
  ].join("\n");
}

/**
 * Accept a structured invoice or a plain-English payment request.
 * The agent backend and the browser use the same function.
 */
export function parseIntent(raw: string): ParseResult {
  const structured = parseInvoice(raw);
  if (structured.ok) return structured;
  return parseNaturalLanguage(raw);
}

function parseNaturalLanguage(raw: string): ParseResult {
  const errors: string[] = [];
  const text = raw.replace(/\s+/g, " ").trim();
  if (!text) {
    return { ok: false, errors: ["Type a payment in plain English, or paste a structured invoice."] };
  }

  const addressMatch = text.match(/0x[a-fA-F0-9]{40}/);
  let payee: Address | undefined;
  if (!addressMatch || !isAddress(addressMatch[0], { strict: false })) {
    errors.push("Include the payee wallet as a 0x address.");
  } else if (getAddress(addressMatch[0]) === zeroAddress) {
    errors.push("The zero address cannot receive tUSD8.");
  } else {
    payee = getAddress(addressMatch[0]);
  }

  let amountRaw: string | undefined;
  const amountMatch =
    text.match(/\$(\d+(?:\.\d{1,6})?)\b/) ||
    text.match(/(\d+(?:\.\d{1,6})?)\s*(?:tusd8|tusd|usd8)\b/i) ||
    text.match(/\b(?:pay|send|charge|invoice)\s+(?:a\s+)?(\d+(?:\.\d{1,6})?)\b/i);
  if (amountMatch) amountRaw = amountMatch[1];

  let amount: bigint | undefined;
  if (!amountRaw || !/^\d+(\.\d{1,6})?$/.test(amountRaw)) {
    errors.push("Include an amount in tUSD8, with at most 6 decimal places (for example 12.50 tUSD8).");
  } else {
    const [whole, frac = ""] = amountRaw.split(".");
    const value = BigInt(whole) * 1_000_000n + BigInt(frac.padEnd(6, "0"));
    if (value === 0n) errors.push("Amount must be greater than zero.");
    else if (value >= 2n ** 128n) errors.push("Amount is too large.");
    else amount = value;
  }

  let parsedMode: ModeName | undefined;
  const lower = text.toLowerCase();
  const escrowHint = /\bescrow\b|\block\b|\bmilestone\b/.test(lower);
  const subHint = /\bsubscription\b|\bsubscribe\b|\bmonthly\b|\brecurring\b|\bseat\b/.test(lower);
  if (escrowHint && !subHint) parsedMode = "escrow";
  else if (subHint && !escrowHint) parsedMode = "subscription";
  else if (escrowHint && subHint) errors.push("Say either escrow or subscription, not both.");
  else errors.push("Say whether this is an escrow or a subscription.");

  let payeeName: string | undefined;
  const nameMatch =
    text.match(/\bto\s+([A-Za-z][A-Za-z0-9 .&'-]{0,62}?)\s+(?:at\s+0x|for\b|as\b)/i) ||
    text.match(/\bsend\s+([A-Za-z][A-Za-z0-9 .&'-]{0,62}?)\s+a\s+/i) ||
    text.match(/\bpayee\s+([A-Za-z][A-Za-z0-9 .&'-]{0,62}?)\s+(?:at\s+0x|for\b|,|$)/i);
  if (nameMatch) payeeName = nameMatch[1].trim().replace(/[.,;:]+$/, "");
  if (!payeeName) errors.push("Name the payee, for example “to Northwind Studio”.");
  else if (hasControl(payeeName) || byteLength(payeeName) > MAX_NAME_BYTES) {
    errors.push("Payee name must be 1 to 64 bytes and contain no control characters.");
  }

  let memo = "";
  const memoMatch = text.match(/\b(?:for|memo|because|re:)\s+(.+?)(?:\s+as\s+(?:an\s+)?(?:escrow|subscription)\b|$)/i);
  if (memoMatch) {
    memo = memoMatch[1].trim().replace(/[.,;]+$/, "");
    memo = memo.replace(/\s+at\s+0x[a-fA-F0-9]{40}/i, "").trim();
  }
  if (hasControl(memo) || byteLength(memo) > MAX_MEMO_BYTES) {
    errors.push("Memo must be at most 96 bytes and contain no control characters.");
  }

  if (errors.length || !parsedMode || !payeeName || !payee || amount === undefined) {
    return { ok: false, errors };
  }
  return { ok: true, invoice: { mode: parsedMode, payeeName, payee, amount, memo } };
}
