import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  advise,
  formatInvoice,
  hashName,
  parseIntent,
  parseInvoice,
  SAMPLE_ESCROW,
  SAMPLE_NL_ESCROW,
  SAMPLE_NL_SUBSCRIPTION,
  stageArgs,
  withAddress,
  type SessionSnapshot,
} from "./assistant";

const NOW = 1_800_000_000;
const PAYEE = "0x1111111111111111111111111111111111111111";

function session(over: Partial<SessionSnapshot> = {}): SessionSnapshot {
  return {
    open: true,
    revoked: false,
    expiresAt: NOW + 86_400,
    cap: 50_000_000n,
    perPaymentCap: 15_000_000n,
    balance: 20_000_000n,
    locked: 0n,
    settled: 0n,
    ...over,
  };
}

function ready(text: string, over: Partial<Parameters<typeof advise>[0]> = {}) {
  return advise({
    parsed: parseInvoice(text),
    configured: true,
    now: NOW,
    wallet: "ready",
    directoryState: "ready",
    directory: { active: true, name: "Northwind Studio" },
    session: session(),
    ...over,
  });
}

describe("parseInvoice", () => {
  it("reads an escrow invoice", () => {
    const parsed = parseInvoice(SAMPLE_ESCROW);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.invoice.mode, "escrow");
    assert.equal(parsed.invoice.amount, 12_500_000n);
    assert.equal(parsed.invoice.payeeName, "Northwind Studio");
    assert.equal(parsed.invoice.memo, "Milestone 1 brand film");
  });

  it("accepts subscription and six decimals", () => {
    const parsed = parseInvoice("mode: Subscription\npayee: Northwind Studio\naddress: " + PAYEE + "\namount: 1.123456\nmemo: ok");
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.invoice.mode, "subscription");
    assert.equal(parsed.invoice.amount, 1_123_456n);
  });

  it("rejects seven decimals, a zero amount, and a zero address", () => {
    const decimals = parseInvoice(`mode: escrow\npayee: Ada\naddress: ${PAYEE}\namount: 1.1234567\n`);
    assert.equal(decimals.ok, false);
    const zero = parseInvoice(`mode: escrow\npayee: Ada\naddress: ${PAYEE}\namount: 0\n`);
    assert.equal(zero.ok, false);
    const addr = parseInvoice("mode: escrow\npayee: Ada\naddress: 0x0000000000000000000000000000000000000000\namount: 1\n");
    assert.equal(addr.ok, false);
  });

  it("rejects a 65-byte name and a 97-byte memo", () => {
    const name = "a".repeat(65);
    const parsed = parseInvoice(`mode: escrow\npayee: ${name}\naddress: ${PAYEE}\namount: 1\nmemo: ok\n`);
    assert.equal(parsed.ok, false);
    const memo = "m".repeat(97);
    const parsedMemo = parseInvoice(`mode: escrow\npayee: Ada\naddress: ${PAYEE}\namount: 1\nmemo: ${memo}\n`);
    assert.equal(parsedMemo.ok, false);
  });
});

describe("hashName", () => {
  it("matches the Solidity keccak256 of the UTF-8 name", () => {
    assert.equal(hashName("Northwind Studio"), "0x895bc951be590317a1b50a224cb50d0f7f4b6ca24704c69f90e70fb185d5d4de");
    assert.equal(hashName("hello"), "0x1c8aff950685c2ed4bc3174f3472287b56d9517b9c948127319a09a7a36deac8");
  });
});

describe("stageArgs", () => {
  it("builds a stage tuple and nothing else", () => {
    const parsed = parseInvoice(SAMPLE_ESCROW);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    const args = stageArgs(parsed.invoice);
    assert.equal(args.length, 6);
    assert.equal(args[1], hashName("Northwind Studio"));
    assert.equal(args[2], 12_500_000n);
    assert.equal(args[3], 1);
    assert.equal(args[4], "Northwind Studio");
  });
});

describe("advise", () => {
  it("allows a matching escrow that fits the session", () => {
    const result = ready(SAMPLE_ESCROW);
    assert.equal(result.canStage, true);
    assert.match(result.lines.map((line) => line.text).join("\n"), /does not pay the studio/);
  });

  it("blocks a name mismatch, a revoke, an expiry, and a cap breach", () => {
    assert.equal(ready(SAMPLE_ESCROW, { directory: { active: true, name: "Other" } }).canStage, false);
    assert.equal(ready(SAMPLE_ESCROW, { session: session({ revoked: true }) }).canStage, false);
    assert.equal(ready(SAMPLE_ESCROW, { session: session({ expiresAt: NOW }) }).canStage, false);
    assert.equal(ready(SAMPLE_ESCROW, { session: session({ perPaymentCap: 1_000_000n }) }).canStage, false);
  });

  it("warns on a low balance but still allows the stage", () => {
    const result = ready(SAMPLE_ESCROW, { session: session({ balance: 1n }) });
    assert.equal(result.canStage, true);
    assert.ok(result.lines.some((line) => line.tone === "warn"));
  });

  it("stays a preview when contracts are not configured", () => {
    const result = ready(SAMPLE_ESCROW, { configured: false, directoryState: "hidden" });
    assert.equal(result.canStage, false);
    assert.match(result.lines.map((line) => line.text).join("\n"), /preview/);
  });
});

describe("withAddress", () => {
  it("replaces the address line", () => {
    const next = withAddress(SAMPLE_ESCROW, "0x2222222222222222222222222222222222222222");
    assert.match(next, /address: 0x2222222222222222222222222222222222222222/);
    assert.doesNotMatch(next, /0x1111111111111111111111111111111111111111/);
  });
});

describe("boundaries", () => {
  it("keeps settlement calls out of the assistant and the invoice panel", () => {
    const assistant = readFileSync(new URL("./assistant.ts", import.meta.url), "utf8");
    const panel = readFileSync(new URL("../components/InvoicePanel.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(assistant, /functionName/);
    assert.match(panel, /functionName:\s*"stage"/);
    assert.doesNotMatch(panel, /functionName:\s*"(approve|release|refund|revoke|withdraw|deposit)"/);
  });
});

describe("parseIntent", () => {
  it("reads a plain-English escrow request", () => {
    const parsed = parseIntent(SAMPLE_NL_ESCROW);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.invoice.mode, "escrow");
    assert.equal(parsed.invoice.amount, 12_500_000n);
    assert.equal(parsed.invoice.payeeName, "Northwind Studio");
    assert.equal(parsed.invoice.payee.toLowerCase(), PAYEE);
    assert.equal(parsed.invoice.memo, "Milestone 1 brand film");
  });

  it("reads a plain-English subscription request", () => {
    const parsed = parseIntent(SAMPLE_NL_SUBSCRIPTION);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    assert.equal(parsed.invoice.mode, "subscription");
    assert.equal(parsed.invoice.amount, 4_000_000n);
    assert.equal(parsed.invoice.payeeName, "Northwind Studio");
    assert.match(parsed.invoice.memo, /November seat/i);
  });

  it("still reads a structured invoice", () => {
    const parsed = parseIntent(SAMPLE_ESCROW);
    assert.equal(parsed.ok, true);
  });

  it("round-trips through formatInvoice", () => {
    const parsed = parseIntent(SAMPLE_NL_ESCROW);
    assert.equal(parsed.ok, true);
    if (!parsed.ok) return;
    const again = parseIntent(formatInvoice(parsed.invoice));
    assert.deepEqual(again, parsed);
  });

  it("asks for a mode when none is given", () => {
    const parsed = parseIntent(`Pay 12.50 tUSD8 to Northwind Studio at ${PAYEE}`);
    assert.equal(parsed.ok, false);
    if (parsed.ok) return;
    assert.ok(parsed.errors.some((e) => /escrow or a subscription/i.test(e)));
  });
});
